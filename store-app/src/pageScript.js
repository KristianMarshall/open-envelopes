// Runs inside the budget's page. A web view ignores download links to files
// made in the page (a CSV export, a backup copy), so this reads the file and
// posts it to the app: { type: "file", name, mimeType, base64 }. Links are
// clicked by people and by code (`link.click()` on a link that was never in
// the page), so both are watched. Kept as text because it isn't the app's code.
export const PAGE_SCRIPT = `(function () {
  if (window.openEnvelopesFiles) return;
  window.openEnvelopesFiles = true;
  var post = function (message) {
    window.ReactNativeWebView.postMessage(JSON.stringify(message));
  };
  var save = function (link) {
    var name = link.download;
    fetch(link.href)
      .then(function (response) {
        if (!response.ok) throw new Error("The server answered " + response.status);
        return response.blob();
      })
      .then(function (blob) {
        var reader = new FileReader();
        reader.onload = function () {
          var text = reader.result;
          post({ type: "file", name: name, mimeType: blob.type, base64: text.slice(text.indexOf(",") + 1) });
        };
        reader.onerror = function () {
          post({ type: "fileFailed" });
        };
        reader.readAsDataURL(blob);
      })
      .catch(function () {
        post({ type: "fileFailed" });
      });
  };
  var click = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () {
    if (this.hasAttribute("download")) save(this);
    else click.call(this);
  };
  document.addEventListener("click", function (event) {
    var link = event.target.closest && event.target.closest("a[download]");
    if (!link) return;
    event.preventDefault();
    save(link);
  });
})();
true;`;
