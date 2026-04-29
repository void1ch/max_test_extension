// Скрипт для popup окна настроек

document.addEventListener('DOMContentLoaded', async () => {
  const messengerUrlInput = document.getElementById('messengerUrl');
  const targetGroupIdInput = document.getElementById('targetGroupId');
  const redirectUrlInput = document.getElementById('redirectUrl');
  const saveBtn = document.getElementById('saveBtn');
  const statusDiv = document.getElementById('status');
  
  // Загрузка текущих настроек
  try {
    const settings = await chrome.runtime.sendMessage({ action: 'getSettings' });
    
    if (settings) {
      messengerUrlInput.value = settings.messengerUrl || '';
      targetGroupIdInput.value = settings.targetGroupId || '';
      redirectUrlInput.value = settings.redirectUrl || '';
    }
  } catch (error) {
    console.log('Не удалось загрузить настройки:', error);
  }
  
  // Сохранение настроек
  saveBtn.addEventListener('click', async () => {
    const messengerUrl = messengerUrlInput.value.trim();
    const targetGroupId = targetGroupIdInput.value.trim();
    const redirectUrl = redirectUrlInput.value.trim();
    
    // Валидация
    if (!messengerUrl) {
      showStatus('Пожалуйста, укажите URL мессенджера', 'error');
      return;
    }
    
    if (!targetGroupId) {
      showStatus('Пожалуйста, укажите ID группы', 'error');
      return;
    }
    
    if (!redirectUrl) {
      showStatus('Пожалуйста, укажите страницу для перехода', 'error');
      return;
    }
    
    try {
      await chrome.runtime.sendMessage({
        action: 'updateSettings',
        settings: {
          messengerUrl,
          targetGroupId,
          redirectUrl
        }
      });
      
      showStatus('Настройки успешно сохранены!', 'success');
      
      // Скрыть сообщение через 3 секунды
      setTimeout(() => {
        statusDiv.className = 'status';
        statusDiv.textContent = '';
      }, 3000);
    } catch (error) {
      showStatus('Ошибка при сохранении настроек', 'error');
      console.error('Ошибка:', error);
    }
  });
  
  // Функция отображения статуса
  function showStatus(message, type) {
    statusDiv.textContent = message;
    statusDiv.className = `status ${type}`;
  }
});
