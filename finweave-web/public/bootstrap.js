(function () {
  var savedTheme = localStorage.getItem('finweave.theme');
  if (savedTheme === 'dark' || savedTheme === 'light') {
    document.documentElement.setAttribute('data-theme', savedTheme);
  }

  var version = /Chrome\/(\d+)/.exec(navigator.userAgent);
  if (/; wv\)/.test(navigator.userAgent) && version && Number(version[1]) < 120) {
    document.getElementById('root').textContent =
      'Phiên bản Android System WebView này chưa được hỗ trợ. Cập nhật WebView (Chromium 120 trở lên) rồi mở lại ứng dụng.';
  }
})();
