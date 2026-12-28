// No content scripts run at startup. Only open the workspace on a toolbar click.
chrome.action.onClicked.addListener(async () => {
  const url = chrome.runtime.getURL('index.html')
  const existing = (await chrome.tabs.query({ currentWindow: true })).find((tab) => tab.url === url)
  if (existing) await chrome.tabs.update(existing.id, { active: true })
  else await chrome.tabs.create({ url })
})
