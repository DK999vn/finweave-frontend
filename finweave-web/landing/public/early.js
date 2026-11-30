// FR-LAND-06: giữ sự kiện beforeinstallprompt ngay khi trang bắt đầu tải, để nút "Cài FinWeave" không lỡ sự kiện.
window.addEventListener('beforeinstallprompt', function (event) {
  event.preventDefault();
  window.__fwInstallPrompt = event;
  window.dispatchEvent(new Event('fw-install-ready'));
});
