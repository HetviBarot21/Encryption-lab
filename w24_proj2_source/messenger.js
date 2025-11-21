'use strict'

const {
  bufferToString,
  genRandomSalt,
  generateEG,
  computeDH,
  verifyWithECDSA,
  HMACtoAESKey,
  HMACtoHMACKey,
  HKDF,
  encryptWithGCM,
  decryptWithGCM,
  cryptoKeyToJSON,
  govEncryptionDataStr
} = require('./lib')

class MessengerClient {
  constructor (certAuthorityPublicKey, govPublicKey) {
    this.caPublicKey = certAuthorityPublicKey
    this.govPublicKey = govPublicKey
    this.conns = {}
    this.certs = {}
    this.EGKeyPair = {}
  }

  async generateCertificate (username) {
    this.EGKeyPair = await generateEG()
    const publicKeyJSON = await cryptoKeyToJSON(this.EGKeyPair.pub)
    const certificate = {
      username,
      publicKey: publicKeyJSON
    }
    return certificate
  }

  async receiveCertificate (certificate, signature) {
    const certString = JSON.stringify(certificate)
    const isValid = await verifyWithECDSA(this.caPublicKey, certString, signature)
    if (!isValid) {
      throw new Error('Certificate signature verification failed')
    }
    const { subtle } = require('node:crypto').webcrypto
    const publicKey = await subtle.importKey(
      'jwk',
      certificate.publicKey,
      { name: 'ECDH', namedCurve: 'P-384' },
      true,
      []
    )
    this.certs[certificate.username] = {
      username: certificate.username,
      publicKey
    }
  }

  async initSessionAsSender (name) {
    const DHs = await generateEG()
    const recipientCert = this.certs[name]
    const sharedSecret = await computeDH(this.EGKeyPair.sec, recipientCert.publicKey)
    const rootKey = sharedSecret
    const dh = await computeDH(DHs.sec, recipientCert.publicKey)
    const [newRootKey, CKs] = await HKDF(rootKey, dh, 'ratchet-str')
    this.conns[name] = {
      rootKey: newRootKey,
      DHs,
      DHr: null,
      CKs,
      CKr: null,
      Ns: 0,
      Nr: 0,
      PN: 0,
      isInitiator: true
    }
  }

  async initSessionAsReceiver (name) {
    const senderCert = this.certs[name]
    const sharedSecret = await computeDH(this.EGKeyPair.sec, senderCert.publicKey)
    const rootKey = sharedSecret
    this.conns[name] = {
      rootKey,
      DHs: null,
      DHr: null,
      CKs: null,
      CKr: null,
      Ns: 0,
      Nr: 0,
      PN: 0,
      isInitiator: false
    }
  }

  async performReceivingDHRatchet (name) {
    const conn = this.conns[name]
    let dh
    if (conn.DHs === null) {
      dh = await computeDH(this.EGKeyPair.sec, conn.DHr)
    } else {
      dh = await computeDH(conn.DHs.sec, conn.DHr)
    }
    const [newRootKey, CKr] = await HKDF(conn.rootKey, dh, 'ratchet-str')
    conn.rootKey = newRootKey
    conn.CKr = CKr
    conn.Nr = 0
  }

  async performSendingDHRatchet (name) {
    const conn = this.conns[name]
    conn.PN = conn.Ns
    conn.DHs = await generateEG()
    const dh = await computeDH(conn.DHs.sec, conn.DHr)
    const [newRootKey, CKs] = await HKDF(conn.rootKey, dh, 'ratchet-str')
    conn.rootKey = newRootKey
    conn.CKs = CKs
    conn.Ns = 0
  }

  async deriveSendingKey (name) {
    const conn = this.conns[name]
    const messageKey = await HMACtoAESKey(conn.CKs, 'message-key')
    conn.CKs = await HMACtoHMACKey(conn.CKs, 'chain-key')
    conn.Ns++
    return messageKey
  }

  async deriveReceivingKey (name) {
    const conn = this.conns[name]
    const messageKey = await HMACtoAESKey(conn.CKr, 'message-key')
    conn.CKr = await HMACtoHMACKey(conn.CKr, 'chain-key')
    conn.Nr++
    return messageKey
  }

  async encryptForGovernment (messageKey) {
    const govEphemeral = await generateEG()
    const govDH = await computeDH(govEphemeral.sec, this.govPublicKey)
    const govAESKey = await HMACtoAESKey(govDH, govEncryptionDataStr)
    const { subtle } = require('node:crypto').webcrypto
    const mkBuffer = await subtle.exportKey('raw', messageKey)
    const ivGov = genRandomSalt(16)
    const cGov = await encryptWithGCM(govAESKey, mkBuffer, ivGov)
    return {
      vGov: govEphemeral.pub,
      cGov,
      ivGov
    }
  }

  async sendMessage (name, plaintext) {
    if (!this.conns[name]) {
      await this.initSessionAsSender(name)
    }
    const conn = this.conns[name]
    if (conn.DHr !== null && conn.CKs === null) {
      await this.performSendingDHRatchet(name)
    }
    const messageKey = await this.deriveSendingKey(name)
    const govData = await this.encryptForGovernment(messageKey)
    const receiverIV = genRandomSalt(16)
    const DHpublicJSON = await cryptoKeyToJSON(conn.DHs.pub)
    const header = {
      DHpublic: DHpublicJSON,
      N: conn.Ns - 1,
      PN: conn.PN,
      vGov: govData.vGov,
      cGov: govData.cGov,
      ivGov: govData.ivGov,
      receiverIV
    }
    const ciphertext = await encryptWithGCM(messageKey, plaintext, receiverIV, JSON.stringify(header))
    return [header, ciphertext]
  }

  async receiveMessage (name, [header, ciphertext]) {
    if (!this.conns[name]) {
      await this.initSessionAsReceiver(name)
    }
    const conn = this.conns[name]
    const { subtle } = require('node:crypto').webcrypto
    const DHpublic = await subtle.importKey(
      'jwk',
      header.DHpublic,
      { name: 'ECDH', namedCurve: 'P-384' },
      true,
      []
    )
    const DHpublicJSON = await cryptoKeyToJSON(DHpublic)
    const storedDHrJSON = conn.DHr ? await cryptoKeyToJSON(conn.DHr) : null
    const isDifferentKey = !storedDHrJSON || JSON.stringify(DHpublicJSON) !== JSON.stringify(storedDHrJSON)
    if (isDifferentKey) {
      conn.DHr = DHpublic
      await this.performReceivingDHRatchet(name)
      if (conn.DHs === null) {
        conn.DHs = await generateEG()
      }
      conn.CKs = null
    }
    const messageKey = await this.deriveReceivingKey(name)
    const plaintextBuffer = await decryptWithGCM(messageKey, ciphertext, header.receiverIV, JSON.stringify(header))
    return bufferToString(plaintextBuffer)
  }
};

module.exports = {
  MessengerClient
}
