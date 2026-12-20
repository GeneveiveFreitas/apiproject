
const fileInput = document.getElementById('FileInput');
const uploadImageLabel = document.getElementById('UploadImageLabel');
const imagePreview = document.getElementById('ImagePreview');
const imagePreviewFrame = document.getElementById('ImagePreviewFrame');
const result = document.getElementById('Result');
const colorOverlay = document.getElementById('colorOverlay');
const paletteOutput = document.getElementById('PaletteOutput');
const paletteSavePanel = document.getElementById('PaletteSavePanel');
const paletteSaveOptions = document.getElementById('PaletteSaveOptions');
const openPaletteSaveOptionsButton = document.getElementById('OpenPaletteSaveOptionsButton');
const paletteFolderSelect = document.getElementById('PaletteFolderSelect');
const saveToSidebarButton = document.getElementById('SaveToSidebarButton');
const saveToFolderButton = document.getElementById('SaveToFolderButton');
const cancelPaletteSaveButton = document.getElementById('CancelPaletteSaveButton');
const paletteLoginButton = document.getElementById('PaletteLoginButton');
const paletteSaveStatus = document.getElementById('PaletteSaveStatus');
const folderMenu = window.folderMenu;
let previewUrl;
let paletteSavedFolders = folderMenu.getFolders();
let paletteFolderError = folderMenu.getError();
let currentPalette = [];
let analysisVersion = 0;
let paletteSavePending = false;

function extractImageColors(image) {
  const maxDimension = 128;
  const scale = Math.min(1, maxDimension / Math.max(image.naturalWidth, image.naturalHeight));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));

  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) {
    throw new Error('Unable to read this image in your browser.');
  }

  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
  const histogram = new Map();

  for (let index = 0; index < pixels.length; index += 4) {
    if (pixels[index + 3] < 128) continue;

    const red = pixels[index];
    const green = pixels[index + 1];
    const blue = pixels[index + 2];
    const key = ((red >> 3) << 10) | ((green >> 3) << 5) | (blue >> 3);
    let bucket = histogram.get(key);

    if (!bucket) {
      bucket = { count: 0, red: 0, green: 0, blue: 0 };
      histogram.set(key, bucket);
    }

    bucket.count += 1;
    bucket.red += red;
    bucket.green += green;
    bucket.blue += blue;
  }

  const buckets = Array.from(histogram.values()).sort((first, second) => second.count - first.count);
  if (buckets.length === 0) {
    throw new Error('No visible colors were found in this image.');
  }

  const averageColor = bucket => ({
    red: bucket.red / bucket.count,
    green: bucket.green / bucket.count,
    blue: bucket.blue / bucket.count
  });
  const distanceSquared = (first, second) =>
    (first.red - second.red) ** 2 +
    (first.green - second.green) ** 2 +
    (first.blue - second.blue) ** 2;
  const centers = [averageColor(buckets[0])];

  while (centers.length < Math.min(5, buckets.length)) {
    let bestBucket;
    let bestScore = 0;

    buckets.forEach(bucket => {
      const color = averageColor(bucket);
      const nearestDistance = Math.min(...centers.map(center => distanceSquared(color, center)));
      const score = nearestDistance * Math.sqrt(bucket.count);

      if (score > bestScore) {
        bestScore = score;
        bestBucket = color;
      }
    });

    if (!bestBucket) break;
    centers.push(bestBucket);
  }

  let clusters = [];
  for (let iteration = 0; iteration < 8; iteration += 1) {
    clusters = centers.map(() => ({ count: 0, red: 0, green: 0, blue: 0 }));

    buckets.forEach(bucket => {
      const color = averageColor(bucket);
      let closestIndex = 0;
      let closestDistance = Infinity;

      centers.forEach((center, index) => {
        const distance = distanceSquared(color, center);
        if (distance < closestDistance) {
          closestDistance = distance;
          closestIndex = index;
        }
      });

      const cluster = clusters[closestIndex];
      cluster.count += bucket.count;
      cluster.red += bucket.red;
      cluster.green += bucket.green;
      cluster.blue += bucket.blue;
    });

    centers.splice(0, centers.length, ...clusters
      .filter(cluster => cluster.count > 0)
      .map(averageColor));
  }

  return clusters
    .filter(cluster => cluster.count > 0)
    .sort((first, second) => second.count - first.count)
    .map(cluster => ({
      hex: `#${[cluster.red, cluster.green, cluster.blue]
        .map(channel => Math.round(channel / cluster.count).toString(16).padStart(2, '0'))
        .join('')}`,
      name: 'Image color'
    }));
}

function renderPaletteSaveControls() {
  const signedIn = Boolean(window.currentUser);
  const selectedFolderId = paletteFolderSelect.value;
  paletteFolderSelect.replaceChildren();
  paletteLoginButton.hidden = signedIn;
  openPaletteSaveOptionsButton.hidden = !signedIn;
  openPaletteSaveOptionsButton.disabled = paletteSavePending;

  if (!signedIn) {
    paletteSaveOptions.hidden = true;
  }

  const placeholder = document.createElement('option');
  placeholder.value = '';
  placeholder.disabled = true;
  placeholder.selected = true;
  placeholder.textContent = paletteFolderError
    ? 'Folders could not be loaded'
    : paletteSavedFolders.length
      ? 'Choose a folder'
      : 'No custom folders yet';
  paletteFolderSelect.append(placeholder);

  paletteSavedFolders.forEach(folder => {
    const option = document.createElement('option');
    option.value = folder.id;
    option.textContent = folder.name;
    paletteFolderSelect.append(option);
  });

  if (paletteSavedFolders.some(folder => folder.id === selectedFolderId)) {
    paletteFolderSelect.value = selectedFolderId;
  }

  paletteFolderSelect.disabled =
    !signedIn || paletteFolderError.length > 0 || paletteSavedFolders.length === 0 || paletteSavePending;
  saveToSidebarButton.disabled =
    !signedIn || currentPalette.length === 0 || paletteSavePending;
  saveToFolderButton.disabled =
    !signedIn ||
    currentPalette.length === 0 ||
    paletteSavePending ||
    !paletteFolderSelect.value;
  cancelPaletteSaveButton.disabled = paletteSavePending;
}

window.addEventListener('folderschange', event => {
  paletteSavedFolders = event.detail.folders;
  paletteFolderError = event.detail.error;
  renderPaletteSaveControls();
});

window.addEventListener('authchange', event => {
  renderPaletteSaveControls();
});

paletteLoginButton.addEventListener('click', () => {
  window.showLoginDialog();
});

openPaletteSaveOptionsButton.addEventListener('click', () => {
  if (!window.currentUser) {
    window.showLoginDialog();
    return;
  }

  paletteSaveOptions.hidden = false;
  saveToSidebarButton.focus();
});

cancelPaletteSaveButton.addEventListener('click', () => {
  paletteSaveOptions.hidden = true;
  openPaletteSaveOptionsButton.focus();
});

paletteFolderSelect.addEventListener('change', renderPaletteSaveControls);

async function savePalette(folderId = null) {
  if (!window.currentUser) {
    window.showLoginDialog();
    return;
  }

  if (currentPalette.length === 0) {
    paletteSaveStatus.textContent = 'Create a palette before saving.';
    return;
  }

  const folder = folderId !== null
    ? paletteSavedFolders.find(item => item.id === folderId)
    : null;
  if (folderId !== null && !folder) {
    paletteSaveStatus.textContent = 'That folder is no longer available. Choose a folder again.';
    renderPaletteSaveControls();
    return;
  }

  paletteSavePending = true;
  renderPaletteSaveControls();
  paletteSaveStatus.textContent = 'Saving palette...';

  try {
    const response = await fetch('/api/palettes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        folderId: folder ? folder.id : null,
        colors: currentPalette
      })
    });
    const data = await window.readApiJson(response);
    if (!response.ok) {
      throw new Error(data.error || 'Unable to save palette.');
    }

    paletteSaveStatus.textContent = folder
      ? `Palette saved to ${folder.name}.`
      : 'Palette saved to the sidebar.';
    paletteSaveOptions.hidden = true;
    if (folder) {
      await folderMenu.loadFolderPalettes(folder);
    } else {
      await folderMenu.loadRootPalettes();
    }
  } catch (error) {
    paletteSaveStatus.textContent = error instanceof Error
      ? error.message
      : 'Unable to save palette.';
  } finally {
    paletteSavePending = false;
    renderPaletteSaveControls();
  }
}

saveToSidebarButton.addEventListener('click', () => savePalette());
saveToFolderButton.addEventListener('click', () => savePalette(paletteFolderSelect.value));

fileInput.addEventListener('change', async () => {
  analysisVersion += 1;
  const currentAnalysisVersion = analysisVersion;

  if (previewUrl) {
    URL.revokeObjectURL(previewUrl);
    previewUrl = undefined;
  }

  const file = fileInput.files[0];
  if (!file) {
    fileInput.hidden = false;
    uploadImageLabel.hidden = false;
    paletteOutput.hidden = true;
    paletteSavePanel.hidden = true;
    paletteSaveOptions.hidden = true;
    paletteSaveStatus.textContent = '';
    currentPalette = [];
    renderPaletteSaveControls();
    result.replaceChildren();
    colorOverlay.classList.remove('active');
    imagePreview.hidden = true;
    imagePreview.removeAttribute('src');
    imagePreviewFrame.classList.remove('has-image');
    return;
  }

  previewUrl = URL.createObjectURL(file);
  fileInput.hidden = true;
  uploadImageLabel.hidden = true;
  imagePreview.src = previewUrl;
  imagePreview.hidden = false;
  imagePreviewFrame.classList.add('has-image');
  paletteOutput.hidden = false;
  paletteSavePanel.hidden = true;
  paletteSaveOptions.hidden = true;
  currentPalette = [];
  renderPaletteSaveControls();
  paletteSaveStatus.textContent = '';
  result.textContent = 'Finding colors...';

  try {
    try {
      await imagePreview.decode();
    } catch {
      throw new Error('This image format is not supported by your browser. Try a PNG, JPEG, or WebP image.');
    }

    if (currentAnalysisVersion !== analysisVersion) return;

    currentPalette = extractImageColors(imagePreview);
    result.replaceChildren();

    currentPalette.forEach(color => {
      const swatch = document.createElement('button');
      swatch.type = 'button';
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
      swatch.setAttribute('aria-label', `View color details for ${code.toUpperCase()}`);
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
    paletteSavePanel.hidden = false;
    renderPaletteSaveControls();
  } catch (error) {
    if (currentAnalysisVersion !== analysisVersion) return;

    currentPalette = [];
    paletteSavePanel.hidden = true;
    result.textContent = error instanceof Error
      ? error.message
      : 'Color analysis failed. Please try again.';
    renderPaletteSaveControls();
  }
});

document.getElementById('ClearImageButton').addEventListener('click', () => {
  fileInput.value = '';
  fileInput.dispatchEvent(new Event('change'));
});

document.getElementById('closeOverlay').addEventListener('click', () => {
  colorOverlay.classList.remove('active');
});
