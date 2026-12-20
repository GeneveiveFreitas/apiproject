
const fileInput = document.getElementById('FileInput');
const imagePreview = document.getElementById('ImagePreview');
const imagePreviewFrame = document.getElementById('ImagePreviewFrame');
const button = document.getElementById('Button');
const result = document.getElementById('Result');
const colorOverlay = document.getElementById('colorOverlay');
const paletteOutput = document.getElementById('PaletteOutput');
const paletteSaveForm = document.getElementById('PaletteSaveForm');
const paletteFolderSelect = document.getElementById('PaletteFolderSelect');
const savePaletteButton = document.getElementById('SavePaletteButton');
const paletteLoginButton = document.getElementById('PaletteLoginButton');
const paletteSaveStatus = document.getElementById('PaletteSaveStatus');
const addFolderButton = document.getElementById('AddFolderButton');
const folderList = document.getElementById('FolderList');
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
let previewUrl;
let folderThumbnailPreviewUrl;
let savedFolders = [];
let folderError = '';
let currentPalette = [];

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

function renderFolderOptions() {
  const selectedFolderId = paletteFolderSelect.value;
  paletteFolderSelect.replaceChildren();

  const placeholder = document.createElement('option');
  placeholder.value = '';
  placeholder.disabled = true;
  placeholder.selected = true;
  placeholder.textContent = !window.currentUser
    ? 'Log in to save palettes'
    : folderError
      ? 'Folders could not be loaded'
      : savedFolders.length
        ? 'Choose a custom folder'
        : 'Create a custom folder first';
  paletteFolderSelect.append(placeholder);

  savedFolders.forEach(folder => {
    const option = document.createElement('option');
    option.value = folder.id;
    option.textContent = folder.name;
    paletteFolderSelect.append(option);
  });

  if (savedFolders.some(folder => folder.id === selectedFolderId)) {
    paletteFolderSelect.value = selectedFolderId;
  }

  savePaletteButton.disabled =
    currentPalette.length === 0 ||
    !window.currentUser ||
    savedFolders.length === 0 ||
    !paletteFolderSelect.value;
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
  folderPaletteView.hidden = false;
  folderPaletteHeading.textContent = `Palettes in ${folder.name}`;
  savedPaletteList.textContent = 'Loading palettes...';

  try {
    const query = new URLSearchParams({ folderId: folder.id });
    const response = await fetch(`/api/palettes?${query}`);
    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.error || 'Unable to load saved palettes.');
    }

    savedPaletteList.replaceChildren();
    if (data.palettes.length === 0) {
      const emptyMessage = document.createElement('p');
      emptyMessage.className = 'folder-empty';
      emptyMessage.textContent = 'No palettes saved in this folder yet.';
      savedPaletteList.append(emptyMessage);
      return;
    }

    data.palettes.forEach(palette => {
      const paletteCard = document.createElement('article');
      const dateLabel = document.createElement('p');
      const colorList = document.createElement('div');

      paletteCard.className = 'saved-palette-card';
      dateLabel.className = 'saved-palette-date';
      dateLabel.textContent = `Saved ${new Date(palette.createdAt).toLocaleString()}`;
      colorList.className = 'saved-palette-colors';

      palette.colors.forEach(color => {
        const colorLabel = document.createElement('span');
        const swatch = document.createElement('span');
        const code = document.createElement('span');

        colorLabel.className = 'saved-palette-color';
        swatch.className = 'saved-palette-swatch';
        swatch.style.backgroundColor = color.hex;
        swatch.setAttribute('aria-hidden', 'true');
        code.textContent = color.hex;
        colorLabel.title = color.name;
        colorLabel.append(swatch, code);
        colorList.append(colorLabel);
      });

      paletteCard.append(dateLabel, colorList);
      savedPaletteList.append(paletteCard);
    });
  } catch (error) {
    const errorMessage = document.createElement('p');
    errorMessage.className = 'folder-empty';
    errorMessage.textContent = error instanceof Error
      ? error.message
      : 'Unable to load saved palettes.';
    savedPaletteList.replaceChildren(errorMessage);
  }
}

async function loadFolders() {
  savedFolders = [];
  folderError = '';
  renderFolders();
  renderFolderOptions();

  try {
    const response = await fetch('/api/folders');
    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.error || 'Unable to load folders.');
    }

    savedFolders = data.folders;
    renderFolders();
    renderFolderOptions();
  } catch (error) {
    folderError = error instanceof Error
      ? error.message
      : 'Unable to load folders.';
    renderFolders();
    renderFolderOptions();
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
    const data = await response.json();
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
  addFolderButton.textContent = user ? 'New Folder' : 'Log in to save folders';
  paletteLoginButton.hidden = Boolean(user);

  if (!user) {
    savedFolders = [];
    folderError = error || 'Sign in to create and view your folders.';
    folderPaletteView.hidden = true;
    renderFolders();
    renderFolderOptions();
    return;
  }

  folderError = '';
  loadFolders();
});

paletteLoginButton.addEventListener('click', () => {
  window.showLoginDialog();
});

document.getElementById('CloseFolderPaletteButton').addEventListener('click', () => {
  folderPaletteView.hidden = true;
});

paletteFolderSelect.addEventListener('change', renderFolderOptions);

paletteSaveForm.addEventListener('submit', async event => {
  event.preventDefault();

  if (!window.currentUser) {
    window.showLoginDialog();
    return;
  }

  const folder = savedFolders.find(item => item.id === paletteFolderSelect.value);
  if (!folder || currentPalette.length === 0) return;

  savePaletteButton.disabled = true;
  paletteSaveStatus.textContent = 'Saving palette...';

  try {
    const response = await fetch('/api/palettes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        folderId: folder.id,
        colors: currentPalette
      })
    });
    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.error || 'Unable to save palette.');
    }

    paletteSaveStatus.textContent = `Palette saved to ${folder.name}.`;
    await loadFolderPalettes(folder);
  } catch (error) {
    paletteSaveStatus.textContent = error instanceof Error
      ? error.message
      : 'Unable to save palette.';
  } finally {
    renderFolderOptions();
  }
});

fileInput.addEventListener('change', () => {
  if (previewUrl) {
    URL.revokeObjectURL(previewUrl);
    previewUrl = undefined;
  }

  const file = fileInput.files[0];
  if (!file) {
    fileInput.hidden = false;
    button.hidden = true;
    button.disabled = false;
    paletteOutput.hidden = true;
    paletteSaveForm.hidden = true;
    currentPalette = [];
    renderFolderOptions();
    result.replaceChildren();
    colorOverlay.classList.remove('active');
    imagePreview.hidden = true;
    imagePreview.removeAttribute('src');
    imagePreviewFrame.classList.remove('has-image');
    return;
  }

  previewUrl = URL.createObjectURL(file);
  fileInput.hidden = true;
  button.hidden = false;
  imagePreview.src = previewUrl;
  imagePreview.hidden = false;
  imagePreviewFrame.classList.add('has-image');
  paletteOutput.hidden = true;
  paletteSaveForm.hidden = true;
  currentPalette = [];
  renderFolderOptions();
});

document.getElementById('ClearImageButton').addEventListener('click', () => {
  fileInput.value = '';
  fileInput.dispatchEvent(new Event('change'));
});

document.getElementById('closeOverlay').addEventListener('click', () => {
  colorOverlay.classList.remove('active');
});

button.addEventListener('click', async () => {
  const file = fileInput.files[0];
  if (!file) return;

  button.disabled = true;
  paletteOutput.hidden = false;
  paletteSaveForm.hidden = true;
  paletteSaveStatus.textContent = '';
  currentPalette = [];
  renderFolderOptions();
  result.textContent = 'Analyzing image...';

  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    let binary = '';

    for (let i = 0; i < bytes.length; i += 0x8000) {
      binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    }

    const response = await fetch('/api/analyze-colors', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        image: btoa(binary),
        contentType: file.type
      })
    });

    const responseText = await response.text();
    let data;

    try {
      data = responseText ? JSON.parse(responseText) : {};
    } catch {
      throw new Error(`Color analysis returned an invalid response (HTTP ${response.status}).`);
    }

    if (!data || typeof data !== 'object') {
      throw new Error(`Color analysis returned an invalid response (HTTP ${response.status}).`);
    }

    if (!response.ok) {
      const message = data.error || data.status?.text;
      throw new Error(
        typeof message === 'string' ? message : `Color analysis failed (HTTP ${response.status}).`
      );
    }

    const colors = data.result?.colors?.image_colors;
    if (!Array.isArray(colors) || colors.length === 0) {
      throw new Error('The color service returned no image colors. Try another image.');
    }

    currentPalette = colors.slice(0, 5).map(color => ({
      hex: color.html_code || '#ffffff',
      name: color.closest_palette_color || 'Image color'
    }));
    result.replaceChildren();

    currentPalette.forEach(color => {
      const swatch = document.createElement('span');
      swatch.className = 'swatch';

      const code = color.hex;
      const name = color.name;
      const colorBlock = document.createElement('span');
      const codeLabel = document.createElement('span');

      colorBlock.className = 'swatch-color';
      colorBlock.style.backgroundColor = code;
      codeLabel.className = 'swatch-code';
      codeLabel.textContent = code.toUpperCase();
      swatch.append(colorBlock, codeLabel);
      swatch.title = `${name} ${code}`;

      swatch.addEventListener('click', async () => {
        const overlayColor = document.getElementById('overlayColor');
        const overlayName = document.getElementById('overlayName');
        const overlayCode = document.getElementById('overlayCode');

        overlayColor.style.backgroundColor = code;
        overlayName.textContent = name;
        overlayCode.textContent = '';
        colorOverlay.classList.add('active');

        try {
          const response = await fetch(
            `https://www.thecolorapi.com/id?hex=${code.replace('#', '')}`
          );
          const data = await response.json();

          overlayCode.textContent = [
            `HEX: ${data.hex?.value || code}`,
            `RGB: ${data.rgb?.value || ''}`,
            `HSL: ${data.hsl?.value || ''}`,
            `HSV: ${data.hsv?.value || ''}`,
            `CMYK: ${data.cmyk?.value || ''}`
          ].filter(line => !line.endsWith(': ')).join('\n');
        } catch {
          overlayCode.textContent = '';
        }
      });

      result.append(swatch);
    });
    paletteSaveForm.hidden = false;
    renderFolderOptions();
  } catch (error) {
    currentPalette = [];
    paletteSaveForm.hidden = true;
    result.textContent = error instanceof Error
      ? error.message
      : 'Color analysis failed. Please try again.';
    renderFolderOptions();
  } finally {
    button.disabled = false;
  }
});
