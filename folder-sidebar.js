const folderDrawer = document.getElementById('FolderDrawer');
const folderSidebar = document.getElementById('FolderSidebar');
const folderSidebarToggle = document.getElementById('FolderSidebarToggle');
const folderSidebarContent = document.getElementById('FolderSidebarContent');
const paletteDrawer = document.getElementById('PaletteDrawer');
const paletteSidebar = document.getElementById('PaletteSidebar');
const paletteSidebarToggle = document.getElementById('PaletteSidebarToggle');
const paletteSidebarContent = document.getElementById('PaletteSidebarContent');
const paletteLoginPrompt = document.getElementById('PaletteLoginPrompt');
const addFolderButton = document.getElementById('AddFolderButton');
const addFolderIcon = document.getElementById('AddFolderIcon');
const addFolderLabel = document.getElementById('AddFolderLabel');
const folderList = document.getElementById('FolderList');
const rootPaletteSection = document.getElementById('RootPaletteSection');
const rootPaletteList = document.getElementById('RootPaletteList');
const folderPaletteView = document.getElementById('FolderPaletteView');
const folderPaletteHeading = document.getElementById('FolderPaletteHeading');
const savedPaletteList = document.getElementById('SavedPaletteList');
const folderDialog = document.getElementById('FolderDialog');
const folderForm = document.getElementById('FolderForm');
const folderNameInput = document.getElementById('FolderNameInput');
const folderThumbnailInput = document.getElementById('FolderThumbnailInput');
const folderThumbnailPreview = document.getElementById('FolderThumbnailPreview');
const folderFormStatus = document.getElementById('FolderFormStatus');
const createFolderButton = document.getElementById('CreateFolderButton');
let folderThumbnailPreviewUrl;
let savedFolders = [];
let folderError = '';

function setDrawerState(drawer, sidebar, toggle, open, label) {
  drawer.classList.toggle('is-collapsed', !open);
  sidebar.setAttribute('aria-hidden', String(!open));
  sidebar.inert = !open;
  toggle.setAttribute('aria-expanded', String(open));
  toggle.setAttribute('aria-label', `${open ? 'Close' : 'Open'} ${label} sidebar`);
}

function setActiveDrawer(activeDrawer) {
  const foldersOpen = activeDrawer === 'folders';
  const palettesOpen = activeDrawer === 'palettes';

  setDrawerState(folderDrawer, folderSidebar, folderSidebarToggle, foldersOpen, 'folders');
  setDrawerState(paletteDrawer, paletteSidebar, paletteSidebarToggle, palettesOpen, 'palettes');
  folderDrawer.classList.toggle('is-suppressed', palettesOpen);
  paletteDrawer.classList.toggle('is-suppressed', foldersOpen);
  folderSidebarToggle.hidden = palettesOpen;
  paletteSidebarToggle.hidden = foldersOpen;
}

function toggleDrawer(name) {
  const drawer = name === 'folders' ? folderDrawer : paletteDrawer;
  const isOpen = !drawer.classList.contains('is-collapsed');
  setActiveDrawer(isOpen ? null : name);
}

setActiveDrawer(null);

folderSidebarToggle.addEventListener('click', () => toggleDrawer('folders'));
paletteSidebarToggle.addEventListener('click', () => toggleDrawer('palettes'));
document.getElementById('PaletteSidebarLoginButton').addEventListener('click', () => {
  window.showLoginDialog();
});

document.addEventListener('keydown', event => {
  if (event.key !== 'Escape') return;

  const activeDrawer = !folderDrawer.classList.contains('is-collapsed')
    ? 'folders'
    : !paletteDrawer.classList.contains('is-collapsed')
      ? 'palettes'
      : null;
  if (activeDrawer) {
    setActiveDrawer(null);
    (activeDrawer === 'folders' ? folderSidebarToggle : paletteSidebarToggle).focus();
  }
});

function notifyFoldersChanged() {
  renderFolders();
  window.dispatchEvent(new CustomEvent('folderschange', {
    detail: { folders: savedFolders, error: folderError }
  }));
}

function renderFolders() {
  folderList.replaceChildren();

  if (folderError) {
    const errorMessage = document.createElement('p');
    errorMessage.className = 'folder-empty';
    errorMessage.textContent = folderError;
    folderList.append(errorMessage);
    return;
  }

  if (savedFolders.length === 0) {
    const emptyMessage = document.createElement('p');
    emptyMessage.className = 'folder-empty';
    emptyMessage.textContent = 'No custom folders yet.';
    folderList.append(emptyMessage);
    return;
  }

  savedFolders.forEach(folder => {
    const folderCard = document.createElement('div');
    const cardTop = document.createElement('div');
    const nameLabel = document.createElement('span');
    const viewButton = document.createElement('button');

    folderCard.className = 'folder-card';
    cardTop.className = 'folder-card-top';
    const folderVisual = folder.thumbnail
      ? document.createElement('img')
      : document.createElement('span');
    folderVisual.className = folder.thumbnail ? 'folder-thumbnail' : 'folder-icon';
    if (folder.thumbnail) {
      folderVisual.src = folder.thumbnail;
      folderVisual.alt = '';
    } else {
      folderVisual.setAttribute('aria-hidden', 'true');
      folderVisual.textContent = '▰';
    }
    nameLabel.className = 'folder-name';
    nameLabel.textContent = folder.name;
    viewButton.className = 'view-folder-button';
    viewButton.type = 'button';
    viewButton.textContent = 'View palettes';
    viewButton.addEventListener('click', () => loadFolderPalettes(folder));
    cardTop.append(folderVisual, nameLabel);
    folderCard.append(cardTop, viewButton);
    folderList.append(folderCard);
  });
}

async function loadFolderPalettes(folder) {
  rootPaletteSection.hidden = true;
  folderPaletteView.hidden = false;
  folderPaletteHeading.textContent = `Palettes in ${folder.name}`;
  savedPaletteList.textContent = 'Loading palettes...';
  setActiveDrawer('palettes');
  paletteSidebarToggle.focus();

  try {
    const query = new URLSearchParams({ folderId: folder.id });
    const response = await fetch(`/api/palettes?${query}`);
    const data = await window.readApiJson(response);
    if (!response.ok) {
      throw new Error(data.error || 'Unable to load saved palettes.');
    }

    renderPaletteCards(savedPaletteList, data.palettes, 'No palettes saved in this folder yet.');
  } catch (error) {
    const errorMessage = document.createElement('p');
    errorMessage.className = 'folder-empty';
    errorMessage.textContent = error instanceof Error
      ? error.message
      : 'Unable to load saved palettes.';
    savedPaletteList.replaceChildren(errorMessage);
  }
}

function renderPaletteCards(target, palettes, emptyMessageText) {
  target.replaceChildren();
  if (palettes.length === 0) {
    const emptyMessage = document.createElement('p');
    emptyMessage.className = 'folder-empty';
    emptyMessage.textContent = emptyMessageText;
    target.append(emptyMessage);
    return;
  }

  palettes.forEach(palette => {
    const paletteCard = document.createElement('article');
    const dateLabel = document.createElement('p');
    const colorList = document.createElement('div');

    paletteCard.className = 'saved-palette-card';
    dateLabel.className = 'saved-palette-date';
    const savedAt = new Intl.DateTimeFormat(undefined, {
      dateStyle: 'medium',
      timeStyle: 'short'
    }).format(new Date(palette.createdAt));
    dateLabel.textContent = `Saved on ${savedAt}`;
    colorList.className = 'saved-palette-colors';

    palette.colors.forEach(color => {
      const colorLabel = document.createElement('span');
      const swatch = document.createElement('span');
      const code = document.createElement('span');

      colorLabel.className = 'saved-palette-color';
      swatch.className = 'saved-palette-swatch';
      swatch.style.backgroundColor = color.hex;
      swatch.setAttribute('aria-hidden', 'true');
      code.className = 'saved-palette-hex';
      code.textContent = color.hex.toUpperCase();
      colorLabel.title = color.name;
      colorLabel.append(swatch, code);
      colorList.append(colorLabel);
    });

    const testPaletteLink = document.createElement('a');
    const paletteQuery = new URLSearchParams();
    palette.colors.forEach(color => paletteQuery.append('color', color.hex));
    testPaletteLink.className = 'test-palette-button';
    testPaletteLink.href = `color-tester.html?${paletteQuery.toString()}`;
    testPaletteLink.textContent = 'Test in Color Tester';

    paletteCard.append(dateLabel, colorList, testPaletteLink);
    target.append(paletteCard);
  });
}

async function loadRootPalettes({ openDrawer = false } = {}) {
  if (!window.currentUser) {
    rootPaletteSection.hidden = true;
    rootPaletteList.replaceChildren();
    paletteLoginPrompt.hidden = false;
    return;
  }

  paletteLoginPrompt.hidden = true;
  rootPaletteSection.hidden = false;
  folderPaletteView.hidden = true;
  rootPaletteList.textContent = 'Loading palettes...';
  if (openDrawer) {
    setActiveDrawer('palettes');
    paletteSidebarToggle.focus();
  }

  try {
    const response = await fetch('/api/palettes');
    const data = await window.readApiJson(response);
    if (!response.ok) {
      throw new Error(data.error || 'Unable to load saved palettes.');
    }

    renderPaletteCards(rootPaletteList, data.palettes, 'No palettes yet.');
  } catch (error) {
    const errorMessage = document.createElement('p');
    errorMessage.className = 'folder-empty';
    errorMessage.textContent = error instanceof Error
      ? error.message
      : 'Unable to load saved palettes.';
    rootPaletteList.replaceChildren(errorMessage);
  }
}

async function loadFolders() {
  savedFolders = [];
  folderError = '';
  notifyFoldersChanged();

  try {
    const response = await fetch('/api/folders');
    const data = await window.readApiJson(response);
    if (!response.ok) {
      throw new Error(data.error || 'Unable to load folders.');
    }

    savedFolders = data.folders;
    notifyFoldersChanged();
  } catch (error) {
    folderError = error instanceof Error
      ? error.message
      : 'Unable to load folders.';
    notifyFoldersChanged();
  }
}

async function createThumbnailDataUrl(file) {
  const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];
  if (!allowedTypes.includes(file.type)) {
    throw new Error('Choose a JPEG, PNG, or WebP image for the thumbnail.');
  }
  if (file.size > 5 * 1024 * 1024) {
    throw new Error('The selected image must be smaller than 5 MB.');
  }

  const sourceUrl = URL.createObjectURL(file);
  try {
    const image = await new Promise((resolve, reject) => {
      const loadedImage = new Image();
      loadedImage.onload = () => resolve(loadedImage);
      loadedImage.onerror = () => reject(new Error('The selected image could not be opened.'));
      loadedImage.src = sourceUrl;
    });

    const scale = Math.min(1, 320 / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));

    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Unable to prepare the thumbnail image.');
    }

    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);

    const thumbnail = await new Promise(resolve => {
      canvas.toBlob(resolve, 'image/jpeg', 0.75);
    });
    if (!thumbnail) {
      throw new Error('Unable to prepare the thumbnail image.');
    }
    if (thumbnail.size > 100 * 1024) {
      throw new Error('The thumbnail could not be compressed below 100 KB. Choose a simpler image.');
    }

    return await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          resolve(reader.result);
        } else {
          reject(new Error('Unable to read the prepared thumbnail.'));
        }
      };
      reader.onerror = () => reject(new Error('Unable to read the prepared thumbnail.'));
      reader.readAsDataURL(thumbnail);
    });
  } finally {
    URL.revokeObjectURL(sourceUrl);
  }
}

function resetFolderForm() {
  folderForm.reset();
  folderFormStatus.textContent = '';
  folderThumbnailPreview.hidden = true;
  folderThumbnailPreview.removeAttribute('src');
  if (folderThumbnailPreviewUrl) {
    URL.revokeObjectURL(folderThumbnailPreviewUrl);
    folderThumbnailPreviewUrl = undefined;
  }
}

addFolderButton.addEventListener('click', () => {
  if (!window.currentUser) {
    window.showLoginDialog();
    return;
  }

  resetFolderForm();
  folderDialog.showModal();
  folderNameInput.focus();
});

document.getElementById('CancelFolderButton').addEventListener('click', () => {
  folderDialog.close();
});

folderDialog.addEventListener('close', resetFolderForm);

folderThumbnailInput.addEventListener('change', () => {
  if (folderThumbnailPreviewUrl) {
    URL.revokeObjectURL(folderThumbnailPreviewUrl);
    folderThumbnailPreviewUrl = undefined;
  }

  const file = folderThumbnailInput.files[0];
  if (!file) {
    folderThumbnailPreview.hidden = true;
    folderThumbnailPreview.removeAttribute('src');
    return;
  }

  folderThumbnailPreviewUrl = URL.createObjectURL(file);
  folderThumbnailPreview.src = folderThumbnailPreviewUrl;
  folderThumbnailPreview.hidden = false;
  folderFormStatus.textContent = '';
});

folderForm.addEventListener('submit', async event => {
  event.preventDefault();

  if (!window.currentUser) {
    window.showLoginDialog();
    return;
  }

  const name = folderNameInput.value.trim();
  if (!name) {
    folderFormStatus.textContent = 'Folder name cannot be empty.';
    return;
  }

  createFolderButton.disabled = true;
  try {
    const file = folderThumbnailInput.files[0];
    const thumbnail = file ? await createThumbnailDataUrl(file) : null;
    const response = await fetch('/api/folders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, thumbnail })
    });
    const data = await window.readApiJson(response);
    if (!response.ok) {
      throw new Error(data.error || 'Unable to create folder.');
    }

    folderDialog.close();
    await loadFolders();
  } catch (error) {
    folderFormStatus.textContent = error instanceof Error
      ? error.message
      : 'Unable to create folder.';
  } finally {
    createFolderButton.disabled = false;
  }
});

window.addEventListener('authchange', event => {
  const { user, error } = event.detail;
  addFolderLabel.textContent = user ? 'New Folder' : 'Log In';
  addFolderIcon.hidden = !user;
  folderSidebarContent.classList.toggle('is-logged-out', !user);
  paletteSidebarContent.classList.toggle('is-logged-out', !user);
  paletteLoginPrompt.hidden = Boolean(user);
  setActiveDrawer(null);

  if (!user) {
    savedFolders = [];
    folderError = error || 'Sign in to create and view your folders.';
    rootPaletteSection.hidden = true;
    rootPaletteList.replaceChildren();
    folderPaletteView.hidden = true;
    notifyFoldersChanged();
    return;
  }

  folderError = '';
  loadFolders();
  loadRootPalettes();
});

document.getElementById('CloseFolderPaletteButton').addEventListener('click', () => {
  folderPaletteView.hidden = true;
  rootPaletteSection.hidden = false;
});

window.folderMenu = {
  getFolders: () => savedFolders,
  getError: () => folderError,
  loadFolders,
  loadFolderPalettes,
  loadRootPalettes
};
