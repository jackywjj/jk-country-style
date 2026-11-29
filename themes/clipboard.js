async function copyArticleHtml(html, preview) {
  const text = preview.innerText;
  if (navigator.clipboard?.write && typeof ClipboardItem !== 'undefined') {
    try {
      await navigator.clipboard.write([new ClipboardItem({
        'text/html': new Blob([html], { type: 'text/html' }),
        'text/plain': new Blob([text], { type: 'text/plain' }),
      })]);
      return true;
    } catch {
      // Fall back to the browser copy event.
    }
  }

  const selection = window.getSelection();
  const range = document.createRange();
  range.selectNodeContents(preview);
  selection.removeAllRanges();
  selection.addRange(range);
  const write = (event) => {
    if (!event.clipboardData) return;
    event.clipboardData.setData('text/html', html);
    event.clipboardData.setData('text/plain', text);
    event.preventDefault();
  };

  document.addEventListener('copy', write);
  try {
    const copied = document.execCommand('copy');
    if (copied) selection.removeAllRanges();
    return copied;
  } catch {
    return false;
  } finally {
    document.removeEventListener('copy', write);
  }
}
