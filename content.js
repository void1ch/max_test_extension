// Content script для работы на странице мессенджера

// Конфигурация селекторов (должна соответствовать структуре мессенджера Макс)
const SELECTORS = {
  messageContainer: '.message-container, .chat-message, [class*="message"]',
  groupId: '[data-group-id], [data-chat-id], [class*="group"]',
  messageText: '.message-text, .text-content, [class*="text"]',
  timestamp: '.message-time, .timestamp, [class*="time"]',
  senderName: '.sender-name, .author, [class*="sender"]'
};

// Хранилище последних сообщений
let processedMessages = new Set();
const MAX_STORED_MESSAGES = 100;

// Функция для извлечения ID сообщения
function extractMessageId(element) {
  return element.getAttribute('data-message-id') || 
         element.id || 
         element.getAttribute('id') ||
         `${element.textContent}-${element.getAttribute('data-time')}`;
}

// Функция для извлечения текста сообщения
function extractMessageText(element) {
  const textElement = element.querySelector(SELECTORS.messageText);
  return textElement ? textElement.textContent.trim() : element.textContent.trim();
}

// Функция для извлечения имени отправителя
function extractSenderName(element) {
  const senderElement = element.querySelector(SELECTORS.senderName);
  return senderElement ? senderElement.textContent.trim() : 'Неизвестно';
}

// Функция для извлечения времени сообщения
function extractTimestamp(element) {
  const timeElement = element.querySelector(SELECTORS.timestamp);
  return timeElement ? timeElement.textContent.trim() : new Date().toISOString();
}

// Функция для определения группы сообщения
function extractGroupId(element) {
  // Ищем атрибут с ID группы в самом элементе или его родителях
  let current = element;
  while (current && current !== document) {
    const groupId = current.getAttribute('data-group-id') || 
                    current.getAttribute('data-chat-id') ||
                    current.getAttribute('data-room-id');
    if (groupId) {
      return groupId;
    }
    current = current.parentElement;
  }
  
  // Если не нашли в атрибутах, пробуем найти по классам или другим признакам
  const groupElement = element.closest('[class*="group"], [class*="chat"]');
  if (groupElement) {
    return groupElement.getAttribute('data-id') || 
           groupElement.id || 
           groupElement.className;
  }
  
  return null;
}

// Функция для получения всех сообщений на странице
function getAllMessages() {
  const messages = [];
  const messageElements = document.querySelectorAll(SELECTORS.messageContainer);
  
  messageElements.forEach((element) => {
    const messageId = extractMessageId(element);
    const groupId = extractGroupId(element);
    
    if (messageId && groupId) {
      messages.push({
        id: messageId,
        groupId: groupId,
        text: extractMessageText(element),
        sender: extractSenderName(element),
        timestamp: extractTimestamp(element),
        element: element
      });
    }
  });
  
  return messages;
}

// Функция для проверки новых сообщений в целевой группе
function checkForNewMessages(targetGroupId) {
  const allMessages = getAllMessages();
  
  // Фильтруем сообщения только из целевой группы
  const targetMessages = allMessages.filter(msg => {
    // Сравниваем ID группы (может быть точное совпадение или частичное)
    return msg.groupId === targetGroupId || 
           msg.groupId.includes(targetGroupId) ||
           targetGroupId.includes(msg.groupId);
  });
  
  // Сортируем по времени (новые сверху)
  targetMessages.sort((a, b) => {
    const timeA = new Date(a.timestamp).getTime();
    const timeB = new Date(b.timestamp).getTime();
    return timeB - timeA;
  });
  
  // Находим самое новое сообщение
  if (targetMessages.length > 0) {
    const newestMessage = targetMessages[0];
    
    // Проверяем, не обрабатывали ли мы уже это сообщение
    if (!processedMessages.has(newestMessage.id)) {
      // Добавляем в множество обработанных
      processedMessages.add(newestMessage.id);
      
      // Ограничиваем размер множества
      if (processedMessages.size > MAX_STORED_MESSAGES) {
        const firstKey = processedMessages.values().next().value;
        processedMessages.delete(firstKey);
      }
      
      return {
        hasNewMessage: true,
        messageId: newestMessage.id,
        messageText: newestMessage.text,
        groupName: newestMessage.groupId,
        sender: newestMessage.sender,
        timestamp: newestMessage.timestamp
      };
    }
  }
  
  return { hasNewMessage: false };
}

// Обработчик сообщений от background script
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'checkMessages') {
    const result = checkForNewMessages(request.targetGroupId);
    sendResponse(result);
  }
  
  if (request.action === 'getPageInfo') {
    sendResponse({
      url: window.location.href,
      title: document.title
    });
  }
  
  return true; // Для асинхронного ответа
});

// Наблюдатель за изменениями в DOM (для динамически подгружаемых сообщений)
let observer = null;

function startObserving() {
  if (observer) {
    observer.disconnect();
  }
  
  observer = new MutationObserver((mutations) => {
    mutations.forEach((mutation) => {
      if (mutation.addedNodes.length > 0) {
        // Проверяем, не добавилось ли новое сообщение
        mutation.addedNodes.forEach((node) => {
          if (node.nodeType === Node.ELEMENT_NODE) {
            if (node.matches(SELECTORS.messageContainer) || 
                node.querySelector(SELECTORS.messageContainer)) {
              console.log('Обнаружено новое сообщение в DOM');
            }
          }
        });
      }
    });
  });
  
  // Начинаем наблюдение за телом документа
  observer.observe(document.body, {
    childList: true,
    subtree: true
  });
}

// Запускаем наблюдение после загрузки страницы
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', startObserving);
} else {
  startObserving();
}

console.log('Content script мессенджера Макс запущен');
