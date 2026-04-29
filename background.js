// Конфигурация расширения
const CONFIG = {
  // URL мессенджера Макс (замените на ваш)
  messengerUrl: 'https://messenger.max.example.com',
  
  // ID или название группы, за которой следить
  targetGroupId: 'target-group-id', // Замените на реальный ID группы
  
  // Страница, на которую перенаправлять при новом сообщении
  redirectUrl: 'https://example.com/important-page', // Замените на нужный URL
  
  // Текст для поиска в селекторах (настройте под структуру мессенджера)
  selectors: {
    messageContainer: '.message-container',
    groupId: '[data-group-id]',
    messageText: '.message-text',
    timestamp: '.message-time'
  }
};

// Хранилище последних обработанных сообщений
let lastMessageId = null;
let lastMessageTime = null;

// Функция для получения настроек из хранилища
async function getSettings() {
  return new Promise((resolve) => {
    chrome.storage.sync.get(['targetGroupId', 'redirectUrl', 'messengerUrl'], (result) => {
      resolve({
        targetGroupId: result.targetGroupId || CONFIG.targetGroupId,
        redirectUrl: result.redirectUrl || CONFIG.redirectUrl,
        messengerUrl: result.messengerUrl || CONFIG.messengerUrl
      });
    });
  });
}

// Функция для создания уведомления
function showNotification(messageText, groupName) {
  chrome.notifications.create({
    type: 'basic',
    iconUrl: 'icons/icon128.png',
    title: `Новое сообщение от ${groupName}`,
    message: messageText.substring(0, 100),
    priority: 2,
    requireInteraction: true
  }, (notificationId) => {
    console.log('Уведомление создано:', notificationId);
  });
}

// Функция для перенаправления на нужную страницу
function redirectToPage(url) {
  chrome.tabs.create({ url: url, active: true });
}

// Обработка клика по уведомлению
chrome.notifications.onClicked.addListener((notificationId) => {
  getSettings().then((settings) => {
    redirectToPage(settings.redirectUrl);
    chrome.notifications.clear(notificationId);
  });
});

// Основной цикл проверки новых сообщений
async function checkForNewMessages() {
  try {
    const settings = await getSettings();
    
    // Получаем все вкладки с мессенджером
    const tabs = await chrome.tabs.query({ url: `${settings.messengerUrl}*` });
    
    if (tabs.length === 0) {
      console.log('Вкладки с мессенджером не найдены');
      return;
    }
    
    // Отправляем сообщение content script для проверки
    for (const tab of tabs) {
      try {
        const response = await chrome.tabs.sendMessage(tab.id, {
          action: 'checkMessages',
          targetGroupId: settings.targetGroupId
        });
        
        if (response && response.hasNewMessage) {
          const messageId = response.messageId;
          const messageText = response.messageText;
          const groupName = response.groupName;
          
          // Проверяем, не обрабатывали ли мы уже это сообщение
          if (messageId !== lastMessageId) {
            console.log('Новое сообщение обнаружено!', response);
            
            // Показываем уведомление
            showNotification(messageText, groupName);
            
            // Перенаправляем на нужную страницу
            redirectToPage(settings.redirectUrl);
            
            // Обновляем последнее обработанное сообщение
            lastMessageId = messageId;
            lastMessageTime = Date.now();
          }
        }
      } catch (error) {
        console.log('Ошибка при отправке сообщения в таб:', error);
      }
    }
  } catch (error) {
    console.error('Ошибка при проверке сообщений:', error);
  }
}

// Запускаем проверку каждые 5 секунд
chrome.runtime.onInstalled.addListener(() => {
  console.log('Расширение установлено');
  // Устанавливаем интервал проверки
  chrome.alarms.create('checkMessages', { periodInMinutes: 0.083 }); // ~5 секунд
});

// Обработка сигналов от alarm
chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === 'checkMessages') {
    checkForNewMessages();
  }
});

// Также проверяем при старте браузера
checkForNewMessages();

// Обработка сообщений от popup
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'getSettings') {
    getSettings().then(sendResponse);
    return true; // Для асинхронного ответа
  }
  
  if (request.action === 'updateSettings') {
    chrome.storage.sync.set(request.settings, () => {
      sendResponse({ success: true });
    });
    return true;
  }
});
