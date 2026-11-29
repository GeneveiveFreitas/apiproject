
const fileInput = document.getElementById('FileInput');
const imagePreview = document.getElementById('ImagePreview');
const imagePreviewFrame = document.getElementById('ImagePreviewFrame');
const button = document.getElementById('Button');
const result = document.getElementById('Result');
const colorOverlay = document.getElementById('colorOverlay');
const addFolderButton = document.getElementById('AddFolderButton');
const folderList = document.getElementById('FolderList');
let previewUrl;
let savedFolders = [];
let folderError = '';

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
    const folderIcon = document.createElement('span');
    const nameLabel = document.createElement('span');

    folderCard.className = 'folder-card';
    folderIcon.className = 'folder-icon';
    folderIcon.setAttribute('aria-hidden', 'true');
    folderIcon.textContent = '▰';
    nameLabel.className = 'folder-name';
    nameLabel.textContent = folder.name;
    folderCard.append(folderIcon, nameLabel);
    folderList.append(folderCard);
  });
}

async function loadFolders() {
  savedFolders = [];
  folderError = '';
  renderFolders();

  try {
    const response = await fetch('/api/folders');
    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.error || 'Unable to load folders.');
    }

    savedFolders = data.folders;
    renderFolders();
  } catch (error) {
    folderError = error instanceof Error
      ? error.message
      : 'Unable to load folders.';
    renderFolders();
  }
}

addFolderButton.addEventListener('click', async () => {
  const folderName = window.prompt('Folder name');
  if (!folderName) return;

  const trimmedName = folderName.trim();
  if (!trimmedName) {
    folderError = 'Folder name cannot be empty.';
    renderFolders();
    return;
  }

  addFolderButton.disabled = true;
  folderError = '';
  try {
    const response = await fetch('/api/folders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: trimmedName })
    });
    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.error || 'Unable to create folder.');
    }

    await loadFolders();
  } catch (error) {
    folderError = error instanceof Error
      ? error.message
      : 'Unable to create folder.';
    renderFolders();
  } finally {
    addFolderButton.disabled = false;
  }
});

loadFolders();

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

    result.replaceChildren();

    colors.slice(0, 5).forEach(color => {
      const swatch = document.createElement('span');
      swatch.className = 'swatch';

      const code = color.html_code || '#ffffff';
      const name = color.closest_palette_color || 'Image color';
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
  } catch (error) {
    result.textContent = error instanceof Error
      ? error.message
      : 'Color analysis failed. Please try again.';
  } finally {
    button.disabled = false;
  }
});
