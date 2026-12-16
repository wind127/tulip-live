// Clipboard and screenshot controls are independent of the animation.
(() => {
  const button = document.querySelector('#copy-prompt');
  const prompt = document.querySelector('#prompt');
  const feedback = document.querySelector('#copy-status');
  const select = () => {
    const selection = getSelection();
    const range = document.createRange();
    range.selectNodeContents(prompt);
    selection.removeAllRanges();
    selection.addRange(range);
  };
  button.addEventListener('click', async () => {
    let copied = false;
    try {
      await navigator.clipboard.writeText(prompt.textContent.trim());
      copied = true;
    } catch {
      select();
      try {
        copied = document.execCommand('copy');
      } catch {
        // A locked-down browser can still let the visitor copy the selection by hand.
      }
      if (copied) getSelection().removeAllRanges();
    }
    feedback.textContent = copied ? '已复制，粘贴给 AI 助手即可。' : '已选中文字，请用系统复制功能。';
  });

  const dialog = document.querySelector('#zoom');
  const zoomed = document.querySelector('#zoomed');
  const stage = document.querySelector('#stage');
  const glass = document.querySelector('.glass');
  const open = (node, label) => {
    dialog.setAttribute('aria-label', label);
    zoomed.replaceChildren(node);
    dialog.showModal();
    zoomed.scrollLeft = 0;
  };
  document.querySelector('#larger').addEventListener('click', () => open(stage, '放大竖屏画面'));
  document.querySelector('#inspect').addEventListener('click', () => {
    const image = document.querySelector('#desk').cloneNode();
    image.removeAttribute('id');
    open(image, '放大主播控制台截图');
  });
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog) dialog.close();
  });
  dialog.addEventListener('close', () => {
    if (zoomed.contains(stage)) glass.append(stage);
    zoomed.replaceChildren();
  });
})();
