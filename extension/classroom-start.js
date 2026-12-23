(() => {
  const id = MathGaoClassroomModel.readId(location.href, true);
  if (!id) return;

  document.documentElement.dataset.mgqClassroom = '';
  chrome.runtime.onMessage.addListener((message, sender, respond) => {
    if (message.type === 'classroom:probe' && sender.id === chrome.runtime.id) {
      respond(MathGaoClassroomModel.readId(location.href, true));
    }
  });
})();
