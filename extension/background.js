// Clicking the toolbar button (or pressing Alt+Shift+B) opens the side panel.
chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch((error) => console.error(error));
