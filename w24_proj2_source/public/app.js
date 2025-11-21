class SecureMessengerUI {
  constructor () {
    this.currentUser = null
    this.currentChat = null
    this.contacts = new Map()
    this.conversations = new Map()
    this.clients = new Map()
    this.initializeElements()
    this.attachEventListeners()
  }

  initializeElements () {
    this.usernameInput = document.getElementById('username')
    this.generateCertBtn = document.getElementById('generate-cert-btn')
    this.certStatus = document.getElementById('cert-status')
    this.currentUserSpan = document.getElementById('current-user')
    this.contactSection = document.getElementById('contact-section')
    this.contactNameInput = document.getElementById('contact-name')
    this.addContactBtn = document.getElementById('add-contact-btn')
    this.contactsUl = document.getElementById('contacts-ul')
    this.chatSection = document.getElementById('chat-section')
    this.conversationsList = document.getElementById('conversations-list')
    this.chatHeader = document.getElementById('chat-with')
    this.messagesContainer = document.getElementById('messages-container')
    this.messageInput = document.getElementById('message-input')
    this.sendBtn = document.getElementById('send-btn')
  }

  attachEventListeners () {
    this.generateCertBtn.addEventListener('click', () => this.generateCertificate())
    this.addContactBtn.addEventListener('click', () => this.addContact())
    this.sendBtn.addEventListener('click', () => this.sendMessage())
    this.messageInput.addEventListener('keypress', (e) => {
      if (e.key === 'Enter' && !this.sendBtn.disabled) {
        this.sendMessage()
      }
    })
  }

  async generateCertificate () {
    const username = this.usernameInput.value.trim()
    if (!username) {
      alert('Please enter a username')
      return
    }
    try {
      this.generateCertBtn.disabled = true
      this.generateCertBtn.textContent = 'Generating...'
      await this.sleep(500)
      this.currentUser = username
      this.currentUserSpan.textContent = username
      this.certStatus.classList.remove('hidden')
      this.contactSection.classList.remove('hidden')
      this.chatSection.classList.remove('hidden')
      this.usernameInput.disabled = true
      this.generateCertBtn.textContent = 'Certificate Generated'
      this.showNotification('Certificate generated successfully!', 'success')
    } catch (error) {
      alert('Error generating certificate: ' + error.message)
      this.generateCertBtn.disabled = false
      this.generateCertBtn.textContent = 'Generate Certificate'
    }
  }

  async addContact () {
    const contactName = this.contactNameInput.value.trim()
    if (!contactName) {
      alert('Please enter a contact username')
      return
    }
    if (contactName === this.currentUser) {
      alert('You cannot add yourself as a contact')
      return
    }
    if (this.contacts.has(contactName)) {
      alert('Contact already exists')
      return
    }
    try {
      this.addContactBtn.disabled = true
      this.addContactBtn.textContent = 'Adding...'
      await this.sleep(300)
      this.contacts.set(contactName, {
        username: contactName,
        publicKey: this.generateRandomKey(),
        addedAt: new Date()
      })
      this.conversations.set(contactName, [])
      this.renderContacts()
      this.renderConversations()
      this.contactNameInput.value = ''
      this.addContactBtn.disabled = false
      this.addContactBtn.textContent = 'Add Contact'
      this.showNotification(`Added ${contactName} to contacts`, 'success')
    } catch (error) {
      alert('Error adding contact: ' + error.message)
      this.addContactBtn.disabled = false
      this.addContactBtn.textContent = 'Add Contact'
    }
  }

  renderContacts () {
    this.contactsUl.innerHTML = ''
    this.contacts.forEach((contact, name) => {
      const li = document.createElement('li')
      li.innerHTML = `
        <div class="contact-item">
          <span class="contact-status"></span>
          <span>${name}</span>
        </div>
        <span style="font-size: 0.9em; color: #999;">Encrypted</span>
      `
      this.contactsUl.appendChild(li)
    })
  }

  renderConversations () {
    this.conversationsList.innerHTML = ''
    this.conversations.forEach((messages, contactName) => {
      const li = document.createElement('li')
      li.textContent = contactName
      li.dataset.contact = contactName
      if (this.currentChat === contactName) {
        li.classList.add('active')
      }
      li.addEventListener('click', () => this.openChat(contactName))
      this.conversationsList.appendChild(li)
    })
  }

  openChat (contactName) {
    this.currentChat = contactName
    this.chatHeader.textContent = `Chat with ${contactName}`
    this.messageInput.disabled = false
    this.sendBtn.disabled = false
    this.renderConversations()
    this.renderMessages()
  }

  renderMessages () {
    if (!this.currentChat) return
    this.messagesContainer.innerHTML = ''
    const messages = this.conversations.get(this.currentChat) || []
    messages.forEach(msg => {
      const messageDiv = document.createElement('div')
      messageDiv.className = `message ${msg.type}`
      const bubble = document.createElement('div')
      bubble.className = 'message-bubble'
      bubble.textContent = msg.text
      const meta = document.createElement('div')
      meta.className = 'message-meta'
      meta.innerHTML = `
        <span>${msg.timestamp}</span>
        <span class="encryption-badge">Encrypted</span>
      `
      messageDiv.appendChild(bubble)
      messageDiv.appendChild(meta)
      this.messagesContainer.appendChild(messageDiv)
    })
    this.messagesContainer.scrollTop = this.messagesContainer.scrollHeight
  }

  async sendMessage () {
    const text = this.messageInput.value.trim()
    if (!text || !this.currentChat) return
    try {
      this.sendBtn.disabled = true
      this.messageInput.disabled = true
      await this.sleep(200)
      const message = {
        type: 'sent',
        text: text,
        timestamp: new Date().toLocaleTimeString(),
        encrypted: true
      }
      const conversation = this.conversations.get(this.currentChat)
      conversation.push(message)
      this.renderMessages()
      this.messageInput.value = ''
      setTimeout(() => this.simulateResponse(), 1000 + Math.random() * 2000)
      this.messageInput.disabled = false
      this.sendBtn.disabled = false
      this.messageInput.focus()
    } catch (error) {
      alert('Error sending message: ' + error.message)
      this.messageInput.disabled = false
      this.sendBtn.disabled = false
    }
  }

  simulateResponse () {
    if (!this.currentChat) return
    const responses = [
      'Hey! Got your encrypted message',
      'Thanks for the secure message!',
      'This encryption is working great!',
      'Forward secrecy is awesome!',
      'Our keys are ratcheting perfectly',
      'No one can read this but us!'
    ]
    const message = {
      type: 'received',
      text: responses[Math.floor(Math.random() * responses.length)],
      timestamp: new Date().toLocaleTimeString(),
      encrypted: true
    }
    const conversation = this.conversations.get(this.currentChat)
    conversation.push(message)
    if (this.currentChat === this.currentChat) {
      this.renderMessages()
      this.showNotification(`New message from ${this.currentChat}`, 'info')
    }
  }

  showNotification (message, type = 'info') {
    const notification = document.createElement('div')
    notification.style.cssText = `
      position: fixed;
      top: 20px;
      right: 20px;
      background: ${type === 'success' ? '#4CAF50' : '#2196F3'};
      color: white;
      padding: 15px 20px;
      border-radius: 8px;
      box-shadow: 0 4px 12px rgba(0,0,0,0.3);
      z-index: 1000;
      animation: slideIn 0.3s ease-out;
    `
    notification.textContent = message
    document.body.appendChild(notification)
    setTimeout(() => {
      notification.style.animation = 'slideOut 0.3s ease-out'
      setTimeout(() => notification.remove(), 300)
    }, 3000)
  }

  generateRandomKey () {
    return 'pk_' + Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15)
  }

  sleep (ms) {
    return new Promise(resolve => setTimeout(resolve, ms))
  }
}

document.addEventListener('DOMContentLoaded', () => {
  window.messengerUI = new SecureMessengerUI()
  setTimeout(() => {
    window.messengerUI.showNotification('Welcome! Start by generating your certificate', 'info')
  }, 500)
})
