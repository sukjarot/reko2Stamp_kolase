/* ===========================
   REKO2STAMP - MAIN APPLICATION
   ============================ */

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js')
      .then((reg) => {
        console.log('Service Worker terdaftar!', reg.scope);

        function sendSkipWaitingMessage(sw) {
          try {
            sw.postMessage({ type: 'SKIP_WAITING' });
          } catch (e) {
            console.warn('Gagal mengirim pesan ke SW', e);
          }
        }

        if (reg.waiting) {
          sendSkipWaitingMessage(reg.waiting);
        }

        reg.addEventListener('updatefound', () => {
          const newSW = reg.installing;
          if (!newSW) return;
          newSW.addEventListener('statechange', () => {
            if (newSW.state === 'installed') {
              if (navigator.serviceWorker.controller) {
                sendSkipWaitingMessage(newSW);
              }
            }
          });
        });
      })
      .catch((err) => console.log('Gagal daftar Service Worker:', err));

    let refreshing = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (refreshing) return;
      refreshing = true;
      try {
        showToast('Aplikasi diperbarui', 'success');
      } catch (e) {
        console.log('Aplikasi diperbarui — memuat ulang.');
      }
      setTimeout(() => window.location.reload(), 1400);
    });
  });
}

// Global Image and Collage State
let sourceImage = null;
let isUsingCanvasSource = false;
let imgLoaded = false;

let collageImages = [];
let collageFrameTransforms = [];
let originalCollageImages = [];
let originalSelectedLayoutKey = 'auto';
let selectedLayoutKey = 'auto';

// Stamp State
let stamps = [];
let selectedStampId = null;
let stampCounter = 1;
let activeDragStampId = null;

// Collage Frame Selection & Drag State
let activeFrameIndex = null;
let initialFrameTransform = null;
let pinchFrameIndex = null;
let initialFrameScale = 1;
let selectedCollageImageIndex = null;
let dragSwapTargetIndex = null;
let pendingImportChoiceResolve = null;

// Viewport & Pan/Zoom State
let viewScale = 1;
let viewX = 0;
let viewY = 0;

// Crop State
let cropMode = false;
let cropRect = null;
let cropAction = null;
let dragStartPos = { x: 0, y: 0 };
let initialCropRect = null;

// Pinch & Gesture State
let initialPinchDist = 0;
let initialScale = 1;
let isDrawing = false;
let isCollageRenderQueued = false;
let selectedStampFlashFrameId = null;
let isExportRender = false;
let isPanning = false;
let panStartX = 0;
let panStartY = 0;
let canvasDragDepth = 0;
let canvasTapStart = null;
let canvasGestureMoved = false;

// DOM Element References
const addPhotoInput = document.getElementById('addPhotoInput');
const layoutSelect = document.getElementById('layoutSelect');
const layoutPicker = document.getElementById('layoutPicker');
const layoutPickerButton = document.getElementById('layoutPickerButton');
const layoutPickerValue = document.getElementById('layoutPickerValue');
const layoutPickerMenu = document.getElementById('layoutPickerMenu');
const dtInput = document.getElementById('dtInput');
const showDateToggle = document.getElementById('showDateToggle');
const locInput = document.getElementById('locInput');
const gpsBtn = document.getElementById('gpsBtn');
const gpsFollowBtn = document.getElementById('gpsFollowBtn');
const suggestionsBox = document.getElementById('suggestions');
const collageInfo = document.getElementById('collageInfo');
const collageSlotList = document.getElementById('collageSlotList');

const sizeSlider = document.getElementById('sizeSlider');
const sizeValDisplay = document.getElementById('sizeVal');
const opacitySlider = document.getElementById('opacitySlider');
const opacityValDisplay = document.getElementById('opacityVal');
const fontColor = document.getElementById('fontColor');
const fontSelect = document.getElementById('fontSelect');
const stampStyleSelect = document.getElementById('stampStyleSelect');

const stampSelect = document.getElementById('stampSelect');
const addStampBtn = document.getElementById('addStampBtn');
const deleteStampBtn = document.getElementById('deleteStampBtn');
const alignButtons = Array.from(document.querySelectorAll('.stamp-align-btn'));

const resetViewBtn = document.getElementById('resetView');
const toggleCropBtn = document.getElementById('toggleCrop');
const clearBtn = document.getElementById('clearBtn');
const rotateBtn = document.getElementById('rotateBtn');
const canvasContainer = document.getElementById('canvasContainer');
const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

const imageImportPrompt = document.getElementById('imageImportPrompt');
const imageImportPromptText = document.getElementById('imageImportPromptText');
const replaceImageChoice = document.getElementById('replaceImageChoice');
const appendImageChoice = document.getElementById('appendImageChoice');
const cancelImageChoice = document.getElementById('cancelImageChoice');
const toastNotification = document.getElementById('toastNotification');
let toastTimeout = null;

const storageBtn = document.getElementById('storageBtn');
const storageModal = document.getElementById('storageModal');
const filePrefixInput = document.getElementById('filePrefix');
const fileCounterInput = document.getElementById('fileCounter');
const filenamePreview = document.getElementById('filenamePreview');
const dirStatus = document.getElementById('dirStatus');
const storageInfo = document.getElementById('storageInfo');
const activeFolderLabel = document.getElementById('activeFolderLabel');
const clearDirBtn = document.getElementById('clearDirBtn');
const installBtn = document.getElementById('installBtn');

let deferredPrompt = null;

const cameraModal = document.getElementById('cameraModal');
const cameraVideo = document.getElementById('cameraVideo');
const openCameraBtn = document.getElementById('openCameraBtn');
const closeCamBtn = document.getElementById('closeCamBtn');
const shutterBtn = document.getElementById('shutterBtn');
const switchCamBtn = document.getElementById('switchCamBtn');
const rotateCamBtn = document.getElementById('rotateCamBtn');

const mapModal = document.getElementById('mapModal');
const mapBtn = document.getElementById('mapBtn');
const closeMapBtn = document.getElementById('closeMapBtn');

// Initial Date & Time setup
const now = new Date();
const localIso = new Date(now.getTime() - (now.getTimezoneOffset() * 60000)).toISOString().slice(0, 16);
if (dtInput) {
  dtInput.value = localIso;
}

// Layout Picker Synchronization
function getLayoutPickerOptions() {
  return layoutPickerMenu ? Array.from(layoutPickerMenu.querySelectorAll('[role="option"]')) : [];
}

function setLayoutPickerOpen(isOpen, focusSelected = false, focusLast = false) {
  if (!layoutPickerButton || !layoutPickerMenu) return;

  layoutPickerMenu.hidden = !isOpen;
  layoutPickerButton.setAttribute('aria-expanded', String(isOpen));

  if (isOpen && focusSelected) {
    const options = getLayoutPickerOptions();
    const selectedIndex = options.findIndex(option => option.getAttribute('aria-selected') === 'true');
    const targetIndex = selectedIndex >= 0 ? selectedIndex : (focusLast ? options.length - 1 : 0);
    options[targetIndex]?.focus();
  }
}

function initializeLayoutPicker() {
  if (!layoutSelect || !layoutPickerMenu || !layoutPickerButton || !layoutPicker) return;

  const optionElements = Array.from(layoutSelect.options).map(option => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'layout-menu-option';
    button.setAttribute('role', 'option');
    button.setAttribute('aria-selected', 'false');
    button.tabIndex = -1;
    button.dataset.value = option.value;

    const icon = document.createElement('span');
    icon.className = `layout-option-icon layout-option-icon-${option.value}`;
    icon.setAttribute('aria-hidden', 'true');
    const cellCount = option.value === 'vertical' || option.value === 'horizontal' ? 2 : 3;
    for (let index = 0; index < cellCount; index += 1) {
      icon.appendChild(document.createElement('span'));
    }

    const label = document.createElement('span');
    label.className = 'layout-menu-label';
    label.textContent = option.textContent.trim();

    const check = document.createElement('span');
    check.className = 'layout-option-check';
    check.setAttribute('aria-hidden', 'true');
    check.textContent = '✓';

    button.append(icon, label, check);
    button.addEventListener('click', () => {
      layoutSelect.value = option.value;
      layoutSelect.dispatchEvent(new Event('change', { bubbles: true }));
      setLayoutPickerOpen(false);
      layoutPickerButton.focus();
    });

    return button;
  });

  layoutPickerMenu.replaceChildren(...optionElements);

  layoutPickerButton.addEventListener('click', () => {
    setLayoutPickerOpen(layoutPickerMenu.hidden);
  });

  layoutPickerButton.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !layoutPickerMenu.hidden) {
      event.preventDefault();
      setLayoutPickerOpen(false);
      return;
    }

    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    setLayoutPickerOpen(true, true, event.key === 'ArrowUp');
  });

  layoutPickerMenu.addEventListener('keydown', event => {
    const options = getLayoutPickerOptions();
    const currentIndex = options.indexOf(document.activeElement);
    let nextIndex = currentIndex;

    if (event.key === 'ArrowDown') nextIndex = Math.min(currentIndex + 1, options.length - 1);
    else if (event.key === 'ArrowUp') nextIndex = Math.max(currentIndex - 1, 0);
    else if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = options.length - 1;
    else if (event.key === 'Escape') {
      event.preventDefault();
      setLayoutPickerOpen(false);
      layoutPickerButton.focus();
      return;
    } else {
      return;
    }

    event.preventDefault();
    options[nextIndex]?.focus();
  });

  const closeIfFocusLeavesPicker = () => {
    window.setTimeout(() => {
      if (!layoutPicker.contains(document.activeElement) && !layoutPickerMenu.contains(document.activeElement)) {
        setLayoutPickerOpen(false);
      }
    }, 0);
  };
  layoutPicker.addEventListener('focusout', closeIfFocusLeavesPicker);
  layoutPickerMenu.addEventListener('focusout', closeIfFocusLeavesPicker);

  document.addEventListener('pointerdown', event => {
    if (!layoutPicker.contains(event.target) && !layoutPickerMenu.contains(event.target)) {
      setLayoutPickerOpen(false);
    }
  });
}

function syncLayoutPicker() {
  if (layoutSelect) layoutSelect.value = selectedLayoutKey;
  const selectedOption = layoutSelect?.selectedOptions[0];
  if (layoutPickerValue) {
    layoutPickerValue.textContent = selectedOption?.textContent.trim() || 'Pilih layout';
  }
  getLayoutPickerOptions().forEach(option => {
    option.setAttribute('aria-selected', String(option.dataset.value === layoutSelect?.value));
  });
}

function setSelectedLayoutKey(layoutKey) {
  selectedLayoutKey = layoutKey || 'auto';
  syncLayoutPicker();
}

initializeLayoutPicker();
syncLayoutPicker();

if (layoutSelect) {
  layoutSelect.addEventListener('change', () => {
    setSelectedLayoutKey(layoutSelect.value);
    validateLayoutKey();
    updateCollageInfo();

    if (collageImages.length) {
      ensureCollageFrameTransforms();
      rebuildCollageSource();
    }
  });
}

function requestRender() {
  if (!isDrawing) {
    isDrawing = true;
    requestAnimationFrame(() => {
      draw();
      isDrawing = false;
      syncSelectedStampFlash();
    });
  }
}

function showToast(message, type = 'info') {
  if (!toastNotification) return;
  toastNotification.textContent = message;
  toastNotification.className = `toast-notification show ${type}`;
  toastNotification.hidden = false;
  if (toastTimeout) {
    clearTimeout(toastTimeout);
  }
  toastTimeout = setTimeout(() => {
    toastNotification.classList.remove('show');
    toastTimeout = null;
  }, 2600);
}

function syncSelectedStampFlash() {
  const shouldFlash = !!(selectedStampId && imgLoaded && !cropMode);

  if (!shouldFlash) {
    if (selectedStampFlashFrameId !== null) {
      cancelAnimationFrame(selectedStampFlashFrameId);
      selectedStampFlashFrameId = null;
    }
    return;
  }

  if (selectedStampFlashFrameId !== null) return;

  selectedStampFlashFrameId = requestAnimationFrame(() => {
    selectedStampFlashFrameId = null;
    requestRender();
  });
}

function updateTransform() {
  canvas.style.transform = `translate(${viewX}px, ${viewY}px) scale(${viewScale})`;
}

function clampScale(nextScale) {
  return Math.min(Math.max(0.2, nextScale), 10);
}

function setPanningState(isActive) {
  isPanning = isActive;
  if (canvasContainer) {
    canvasContainer.classList.toggle('is-panning', isActive);
  }
}

function applyZoom(nextScale, clientX, clientY) {
  if (!imgLoaded) return;

  const clampedScale = clampScale(nextScale);
  const rect = canvas.getBoundingClientRect();
  const baseLeft = rect.left - viewX;
  const baseTop = rect.top - viewY;
  const localX = (clientX - rect.left) / viewScale;
  const localY = (clientY - rect.top) / viewScale;

  viewScale = clampedScale;
  viewX = clientX - baseLeft - (localX * clampedScale);
  viewY = clientY - baseTop - (localY * clampedScale);
  updateTransform();
}

function updateCollageInfo() {
  if (collageInfo) {
    const capacity = getCollageFrameCapacity(selectedLayoutKey);
    collageInfo.textContent = `Kolase: ${collageImages.length}/${capacity} foto`;
  }
  renderCollageSlots();
}

function clampSelectedCollageImageIndex() {
  if (!collageImages.length) {
    selectedCollageImageIndex = null;
    return;
  }

  if (
    selectedCollageImageIndex === null ||
    selectedCollageImageIndex < 0 ||
    selectedCollageImageIndex >= collageImages.length
  ) {
    selectedCollageImageIndex = collageImages.length - 1;
  }
}

function renderCollageSlots() {
  if (!collageSlotList) return;

  clampSelectedCollageImageIndex();
  collageSlotList.innerHTML = collageImages.map((_, index) => {
    const isActive = index === selectedCollageImageIndex;
    return `
      <div class="collage-slot-row${isActive ? ' is-active' : ''}" data-index="${index}">
        <button class="collage-slot-select" type="button" data-action="select" data-index="${index}">
          Foto ${index + 1}${isActive ? ' - dipilih' : ''}
        </button>
        <button class="collage-slot-delete" type="button" data-action="delete" data-index="${index}">
          Hapus
        </button>
      </div>
    `;
  }).join('');
}

function selectCollageImage(index) {
  if (index < 0 || index >= collageImages.length) return;

  selectedCollageImageIndex = index;
  renderCollageSlots();
  requestRender();
}

function resolveImageImportChoice(choice) {
  if (!pendingImportChoiceResolve) return;

  const resolve = pendingImportChoiceResolve;
  pendingImportChoiceResolve = null;

  if (imageImportPrompt) {
    imageImportPrompt.hidden = true;
  }

  resolve(choice);
}

function requestImageImportChoice(fileCount) {
  if (!collageImages.length) return Promise.resolve('replace');

  const capacity = getActiveFrameCapacity();
  const remainingSlots = Math.max(0, capacity - collageImages.length);
  const noun = fileCount === 1 ? 'foto' : 'foto';

  if (imageImportPromptText) {
    imageImportPromptText.textContent = remainingSlots
      ? `${fileCount} ${noun} siap dimuat. Ganti semua foto saat ini atau tambahkan ke kolase?`
      : `Kolase sudah penuh (${capacity} foto). Ganti semua foto saat ini atau batal.`;
  }

  if (appendImageChoice) {
    appendImageChoice.disabled = remainingSlots <= 0;
    appendImageChoice.textContent = remainingSlots > 0 ? 'Tambah' : 'Penuh';
  }

  if (!imageImportPrompt) {
    return Promise.resolve(confirm('Ganti foto saat ini?') ? 'replace' : 'cancel');
  }

  if (pendingImportChoiceResolve) {
    resolveImageImportChoice('cancel');
  }

  imageImportPrompt.hidden = false;
  return new Promise((resolve) => {
    pendingImportChoiceResolve = resolve;
  });
}

async function importImageFilesWithChoice(fileList) {
  const files = Array.from(fileList || []).filter((file) => file.type.startsWith('image/'));
  if (!files.length) return;

  const choice = await requestImageImportChoice(files.length);
  if (choice === 'replace') {
    await replaceCollageWithFiles(files);
  } else if (choice === 'append') {
    await appendCollageWithFiles(files);
  }
}

function removeCollageImageAt(index) {
  if (index < 0 || index >= collageImages.length) return;

  const removedIndex = index;
  collageImages.splice(index, 1);
  collageFrameTransforms.splice(index, 1);
  originalCollageImages = [...collageImages];
  originalSelectedLayoutKey = selectedLayoutKey;

  if (selectedCollageImageIndex !== null) {
    selectedCollageImageIndex = Math.min(selectedCollageImageIndex, collageImages.length - 1);
    if (selectedCollageImageIndex < 0) selectedCollageImageIndex = null;
  }

  if (cropMode) {
    cancelCrop();
  }

  if (!collageImages.length) {
    sourceImage = null;
    isUsingCanvasSource = false;
    imgLoaded = false;
    resetViewport();
    updateCollageInfo();
    requestRender();
    showToast('Foto dihapus dari kolase.', 'success');
    return;
  }

  rebuildCollageSource();
  showToast(`Foto ${removedIndex + 1} dihapus dari kolase.`, 'success');
}

function ensureCollageFrameTransforms() {
  collageFrameTransforms = collageImages.map((_, index) => (
    normalizeFrameTransform(collageFrameTransforms[index] || getDefaultFrameTransform())
  ));
}

function resetCollageFrameTransforms() {
  collageFrameTransforms = collageImages.map(() => getDefaultFrameTransform());
}

function saveOriginalCollageState(images = collageImages) {
  originalCollageImages = [...images];
  originalSelectedLayoutKey = selectedLayoutKey;
}

function resetImageAdjustments() {
  if (!imgLoaded && !originalCollageImages.length) return;

  if (cropMode) {
    cancelCrop();
  } else {
    cropRect = null;
    cropAction = null;
    if (toggleCropBtn) {
      toggleCropBtn.textContent = 'Potong';
      toggleCropBtn.classList.remove('btn-danger');
      toggleCropBtn.classList.add('btn-secondary');
    }
  }

  activeFrameIndex = null;
  initialFrameTransform = null;
  pinchFrameIndex = null;
  dragSwapTargetIndex = null;
  setPanningState(false);

  if (originalCollageImages.length) {
    setSelectedLayoutKey(originalSelectedLayoutKey || 'auto');
    collageImages = [...originalCollageImages];
    resetCollageFrameTransforms();
    rebuildCollageSource();
    return;
  }

  resetCollageFrameTransforms();
  rebuildCollageSource();
}

function getActiveFrameCapacity() {
  return getCollageFrameCapacity(selectedLayoutKey);
}

function getVisibleCollageCount() {
  return Math.min(collageImages.length, getActiveFrameCapacity());
}

function validateLayoutKey() {
  if (selectedLayoutKey === 'auto') {
    syncLayoutPicker();
    return;
  }

  const presets = COLLAGE_LAYOUT_PRESETS[collageImages.length];
  if (!presets || !presets[selectedLayoutKey]) {
    setSelectedLayoutKey('auto');
    return;
  }

  syncLayoutPicker();
}

function getFrameHitAtCanvasPoint(pos) {
  if (!pos || !collageImages.length) return null;

  return getCollageFrameAtPoint(
    pos.x,
    pos.y,
    canvas.width,
    canvas.height,
    getVisibleCollageCount(),
    selectedLayoutKey
  );
}

function getCollageFrameSlotRect(frameIndex) {
  if (frameIndex === null || frameIndex < 0 || frameIndex >= getVisibleCollageCount()) {
    return null;
  }

  const layout = getCollageLayout(getVisibleCollageCount(), selectedLayoutKey);
  const slot = layout[frameIndex];
  if (!slot) return null;

  const gap = getVisibleCollageCount() > 1 ? Math.max(8, Math.round(Math.min(canvas.width, canvas.height) * 0.008)) : 0;
  return getCollageSlotRect(slot, canvas.width, canvas.height, gap);
}

function applyFrameTransform(frameIndex, nextTransform) {
  if (frameIndex === null || frameIndex < 0 || frameIndex >= collageImages.length) return;

  const layout = getCollageLayout(getVisibleCollageCount(), selectedLayoutKey);
  const gap = getVisibleCollageCount() > 1 ? Math.max(8, Math.round(Math.min(canvas.width, canvas.height) * 0.008)) : 0;
  const slot = layout[frameIndex];
  if (!slot) return;

  const slotRect = getCollageSlotRect(slot, canvas.width, canvas.height, gap);
  const previousTransform = normalizeFrameTransform(collageFrameTransforms[frameIndex]);
  const clampedTransform = clampFrameTransformToSlot(
    collageImages[frameIndex],
    slotRect,
    nextTransform
  );

  if (
    previousTransform.scale === clampedTransform.scale &&
    previousTransform.offsetX === clampedTransform.offsetX &&
    previousTransform.offsetY === clampedTransform.offsetY
  ) {
    return;
  }

  collageFrameTransforms[frameIndex] = clampedTransform;
  requestCollageTransformRender();
}

function zoomFrameAtPoint(frameIndex, scaleFactor, pos) {
  if (frameIndex === null || frameIndex < 0 || !pos) return false;

  ensureCollageFrameTransforms();
  const currentTransform = normalizeFrameTransform(collageFrameTransforms[frameIndex]);
  const nextScale = Math.min(Math.max(currentTransform.scale * scaleFactor, 1), 5);
  const ratio = nextScale / currentTransform.scale;
  const hit = getFrameHitAtCanvasPoint(pos);
  if (!hit || hit.index !== frameIndex) return false;

  const centerX = hit.rect.x + (hit.rect.w / 2);
  const centerY = hit.rect.y + (hit.rect.h / 2);
  const localX = pos.x - centerX;
  const localY = pos.y - centerY;

  applyFrameTransform(frameIndex, {
    scale: nextScale,
    offsetX: localX - ((localX - currentTransform.offsetX) * ratio),
    offsetY: localY - ((localY - currentTransform.offsetY) * ratio)
  });

  return true;
}

function getDefaultStampPosition(index = 0) {
  const width = canvas.width || 1200;
  const height = canvas.height || 1200;
  const metrics = getResponsiveStampMetrics(null, width, height);
  const edgePadding = metrics.margin + metrics.boxPadding;
  const offset = index * Math.round(metrics.fontSize * 1.4);
  return {
    x: edgePadding,
    y: height - edgePadding - offset
  };
}

function getStampAnchorFromLeft(left, width, textAlign) {
  if (textAlign === 'right') return left + width;
  if (textAlign === 'center') return left + (width / 2);
  return left;
}

function placeStampToRightOfActiveStamp(newStamp, activeStamp) {
  if (!newStamp || !activeStamp || !canvas.width) return false;

  const padding = 20;
  const gap = Math.max(24, newStamp.size * 0.8);
  const activeBox = getTextBoundingBox(ctx, activeStamp);
  const newBox = getTextBoundingBox(ctx, newStamp);
  if (!activeBox || !newBox) return false;

  const availableWidth = Math.max(0, canvas.width - (padding * 2));
  const combinedWidth = activeBox.w + gap + newBox.w;

  if (combinedWidth <= availableWidth) {
    let activeLeft = activeBox.x;
    const overflow = (activeLeft + combinedWidth) - (canvas.width - padding);

    if (overflow > 0) activeLeft -= overflow;
    if (activeLeft < padding) activeLeft = padding;

    const newLeft = activeLeft + activeBox.w + gap;
    activeStamp.x = getStampAnchorFromLeft(activeLeft, activeBox.w, getStampTextAlign(activeStamp));
    newStamp.x = getStampAnchorFromLeft(newLeft, newBox.w, getStampTextAlign(newStamp));
    newStamp.y = activeBox.y + newStamp.size;
    return true;
  }

  const newLeft = Math.max(padding, canvas.width - padding - newBox.w);
  const belowTop = activeBox.y + activeBox.h + gap;
  const aboveTop = activeBox.y - newBox.h - gap;
  const hasRoomBelow = canvas.height && belowTop + newBox.h <= canvas.height - padding;
  const nextTop = hasRoomBelow ? belowTop : Math.max(padding, aboveTop);

  newStamp.x = getStampAnchorFromLeft(newLeft, newBox.w, getStampTextAlign(newStamp));
  newStamp.y = nextTop + newStamp.size;
  return true;
}

function createStamp(overrides = {}) {
  const position = getDefaultStampPosition(stamps.length);
  const id = `stamp-${stampCounter++}`;
  return {
    id,
    label: `Stamp ${stampCounter - 1}`,
    x: position.x,
    y: position.y,
    showDate: showDateToggle ? showDateToggle.checked : true,
    dateTime: (dtInput && dtInput.value) || localIso,
    location: (locInput && locInput.value.trim()) || '',
    size: (sizeSlider && parseInt(sizeSlider.value, 10)) || 80,
    opacity: (opacitySlider && parseInt(opacitySlider.value, 10)) || 90,
    color: (fontColor && fontColor.value) || '#ffffff',
    fontFamily: (fontSelect && fontSelect.value) || 'Arial',
    style: (stampStyleSelect && stampStyleSelect.value) || 'classic',
    textAlign: 'left',
    positionPreset: 'left',
    ...overrides
  };
}

function getSelectedStamp() {
  return stamps.find((stamp) => stamp.id === selectedStampId) || null;
}

function refreshStampLabels() {
  stamps.forEach((stamp, index) => {
    stamp.label = `Stamp ${index + 1}`;
  });
}

function renderStampOptions() {
  if (!stampSelect) return;
  refreshStampLabels();
  stampSelect.innerHTML = stamps
    .map((stamp) => `<option value="${stamp.id}">${stamp.label}</option>`)
    .join('');

  if (selectedStampId !== null && !stamps.some((stamp) => stamp.id === selectedStampId) && stamps.length) {
    selectedStampId = stamps[0].id;
  }

  if (selectedStampId !== null && stamps.some((stamp) => stamp.id === selectedStampId)) {
    stampSelect.value = selectedStampId;
  } else {
    stampSelect.selectedIndex = -1;
  }

  if (deleteStampBtn) {
    deleteStampBtn.disabled = stamps.length <= 1 || selectedStampId === null;
  }
}

function syncAlignButtons(stamp) {
  const activePosition = stamp ? (stamp.positionPreset || 'left') : null;
  alignButtons.forEach((button) => {
    const isActive = button.dataset.position === activePosition;
    button.classList.toggle('is-active', isActive);
    button.setAttribute('aria-pressed', isActive ? 'true' : 'false');
  });
}

function moveStampToPreset(stamp, preset) {
  if (!stamp || !preset || !canvas.width || !canvas.height) return;

  const isTop = preset === 'top-left' || preset === 'top-right';
  const horizontal = (preset === 'center')
    ? 'center'
    : ((preset === 'right' || preset === 'bottom-right' || preset === 'top-right') ? 'right' : 'left');
  const metrics = getResponsiveStampMetrics(stamp, canvas.width, canvas.height);
  const edgePadding = metrics.margin + metrics.boxPadding;

  stamp.textAlign = horizontal;
  stamp.x = horizontal === 'center'
    ? canvas.width / 2
    : (horizontal === 'right' ? canvas.width - edgePadding : edgePadding);

  const bbox = getTextBoundingBox(ctx, stamp);
  const blockHeight = bbox ? bbox.h : (metrics.fontSize * 1.25);
  stamp.y = isTop
    ? edgePadding + metrics.fontSize
    : canvas.height - edgePadding - blockHeight + metrics.fontSize;
  stamp.positionPreset = preset;
  constrainStampTextPosition(ctx, stamp, canvas.width, canvas.height);
}

function syncControlsFromStamp(stamp) {
  if (!stamp) return;

  if (showDateToggle) showDateToggle.checked = !!stamp.showDate;
  if (dtInput) dtInput.value = stamp.dateTime || localIso;
  if (locInput) locInput.value = stamp.location || '';
  if (sizeSlider) sizeSlider.value = stamp.size;
  if (sizeValDisplay) sizeValDisplay.textContent = `${stamp.size}px`;
  if (opacitySlider) opacitySlider.value = stamp.opacity;
  if (opacityValDisplay) opacityValDisplay.textContent = `${stamp.opacity}%`;
  if (fontColor) fontColor.value = stamp.color || '#ffffff';
  if (fontSelect) fontSelect.value = stamp.fontFamily || 'Arial';
  if (stampStyleSelect) stampStyleSelect.value = getStampStyle(stamp);
  const activePosition = (stamp.positionPreset || getStampTextAlign(stamp) || 'left');
  stamp.positionPreset = activePosition;
  syncAlignButtons(stamp);
}

function selectStamp(stampId, syncControls = true) {
  selectedStampId = stampId;
  renderStampOptions();

  const stamp = getSelectedStamp();
  if (stamp && syncControls) {
    syncControlsFromStamp(stamp);
  } else {
    syncAlignButtons(stamp);
  }

  requestRender();
}

function clearStampSelection() {
  if (selectedStampId === null) return;
  selectedStampId = null;
  renderStampOptions();
  syncAlignButtons(null);
  requestRender();
}

function clearCollageSelection() {
  if (selectedCollageImageIndex === null) return;
  selectedCollageImageIndex = null;
  renderCollageSlots();
  requestRender();
}

function ensureStampState() {
  if (!stamps.length) {
    stamps = [createStamp()];
    selectedStampId = stamps[0].id;
  } else if (selectedStampId !== null && !stamps.some((stamp) => stamp.id === selectedStampId)) {
    selectedStampId = stamps[0].id;
  }
  renderStampOptions();
}

function syncSelectedStampFromControls() {
  const stamp = getSelectedStamp();
  if (!stamp) return;

  if (showDateToggle) stamp.showDate = showDateToggle.checked;
  if (dtInput) stamp.dateTime = dtInput.value || localIso;
  if (locInput) stamp.location = locInput.value.trim();
  if (sizeSlider) stamp.size = parseInt(sizeSlider.value, 10);
  if (opacitySlider) stamp.opacity = parseInt(opacitySlider.value, 10);
  if (fontColor) stamp.color = fontColor.value || '#ffffff';
  if (fontSelect) stamp.fontFamily = fontSelect.value || 'Arial';
  if (stampStyleSelect) stamp.style = stampStyleSelect.value === 'timemark' ? 'timemark' : 'classic';

  if (stamp.positionPreset === 'left' || stamp.positionPreset === 'center' || stamp.positionPreset === 'right') {
    stamp.textAlign = stamp.positionPreset;
  } else {
    stamp.textAlign = getStampTextAlign(stamp);
  }
  constrainStampTextPosition(ctx, stamp, canvas.width, canvas.height);

  if (sizeValDisplay) sizeValDisplay.textContent = `${stamp.size}px`;
  if (opacityValDisplay) opacityValDisplay.textContent = `${stamp.opacity}%`;
  requestRender();
}

function scaleStampPositions(previousWidth, previousHeight, nextWidth, nextHeight) {
  if (!previousWidth || !previousHeight || !nextWidth || !nextHeight) {
    stamps.forEach((stamp, index) => {
      Object.assign(stamp, getDefaultStampPosition(index));
      constrainStampTextPosition(ctx, stamp, nextWidth || canvas.width, nextHeight || canvas.height);
    });
    return;
  }

  const ratioX = nextWidth / previousWidth;
  const ratioY = nextHeight / previousHeight;

  stamps.forEach((stamp) => {
    stamp.x *= ratioX;
    stamp.y *= ratioY;
    constrainStampTextPosition(ctx, stamp, nextWidth, nextHeight);
  });
}

function resetViewport() {
  viewScale = 1;
  viewX = 0;
  viewY = 0;
  updateTransform();
}

function applySourceImage(nextSource, usingCanvas) {
  const previousWidth = canvas.width;
  const previousHeight = canvas.height;

  sourceImage = nextSource;
  isUsingCanvasSource = usingCanvas;
  imgLoaded = !!nextSource;

  if (!imgLoaded) {
    requestRender();
    return;
  }

  setupHighResCanvas(canvas, ctx, sourceImage, isUsingCanvasSource, MAX_DIMENSION);
  ensureStampState();
  scaleStampPositions(previousWidth, previousHeight, canvas.width, canvas.height);

  if (selectedStampId === null && stamps.length > 0) {
    selectStamp(stamps[0].id, true);
  }

  resetViewport();
  updateCollageInfo();
  requestRender();
}

function composeCurrentCollageSource() {
  if (!collageImages.length) return null;

  ensureCollageFrameTransforms();

  if (collageImages.length === 1 && selectedLayoutKey === 'auto') {
    return collageImages[0];
  }

  return composeCollageCanvas(
    collageImages,
    COLLAGE_MAX_DIMENSION,
    selectedLayoutKey,
    collageFrameTransforms
  );
}

function requestCollageTransformRender() {
  if (isCollageRenderQueued) return;

  isCollageRenderQueued = true;
  requestAnimationFrame(() => {
    isCollageRenderQueued = false;

    if (collageImages.length > 1 || selectedLayoutKey !== 'auto') {
      const composedSource = composeCurrentCollageSource();
      if (composedSource) {
        sourceImage = composedSource;
        isUsingCanvasSource = true;
      }
    }

    requestRender();
  });
}

function rebuildCollageSource() {
  if (!collageImages.length) {
    sourceImage = null;
    isUsingCanvasSource = false;
    imgLoaded = false;
    selectedCollageImageIndex = null;
    updateCollageInfo();
    requestRender();
    return;
  }

  validateLayoutKey();
  clampSelectedCollageImageIndex();
  const composedSource = composeCurrentCollageSource();

  applySourceImage(composedSource, !(composedSource instanceof HTMLImageElement));
  updateCollageInfo();
}

function addStamp() {
  ensureStampState();
  const baseStamp = getSelectedStamp();
  const position = getDefaultStampPosition(stamps.length);
  const newStamp = createStamp({
    x: position.x,
    y: position.y,
    showDate: baseStamp ? baseStamp.showDate : (showDateToggle ? showDateToggle.checked : true),
    dateTime: baseStamp ? baseStamp.dateTime : ((dtInput && dtInput.value) || localIso),
    location: baseStamp ? baseStamp.location : ((locInput && locInput.value.trim()) || ''),
    size: baseStamp ? baseStamp.size : (sizeSlider ? parseInt(sizeSlider.value, 10) : 80),
    opacity: baseStamp ? baseStamp.opacity : (opacitySlider ? parseInt(opacitySlider.value, 10) : 90),
    color: baseStamp ? baseStamp.color : ((fontColor && fontColor.value) || '#ffffff'),
    fontFamily: baseStamp ? baseStamp.fontFamily : ((fontSelect && fontSelect.value) || 'Arial'),
    style: baseStamp ? getStampStyle(baseStamp) : ((stampStyleSelect && stampStyleSelect.value) || 'classic'),
    textAlign: baseStamp ? getStampTextAlign(baseStamp) : 'left',
    positionPreset: baseStamp ? (baseStamp.positionPreset || 'left') : 'left'
  });

  if (baseStamp) {
    placeStampToRightOfActiveStamp(newStamp, baseStamp);
    constrainStampTextPosition(ctx, baseStamp, canvas.width, canvas.height);
  }
  constrainStampTextPosition(ctx, newStamp, canvas.width, canvas.height);
  stamps.push(newStamp);
  selectStamp(newStamp.id, true);
}

function deleteSelectedStamp() {
  if (stamps.length <= 1) return;

  const currentIndex = stamps.findIndex((stamp) => stamp.id === selectedStampId);
  if (currentIndex === -1) return;

  stamps.splice(currentIndex, 1);
  const nextStamp = stamps[Math.max(0, currentIndex - 1)] || stamps[0];
  selectStamp(nextStamp.id, true);
}

function drawSelectedCollageImageOutline() {
  if (
    cropMode ||
    selectedCollageImageIndex === null ||
    selectedCollageImageIndex < 0 ||
    selectedCollageImageIndex >= getVisibleCollageCount()
  ) {
    return;
  }

  const hit = getCollageFrameAtPoint(
    canvas.width / 2,
    canvas.height / 2,
    canvas.width,
    canvas.height,
    1,
    'auto'
  );
  const layout = getCollageLayout(getVisibleCollageCount(), selectedLayoutKey);
  const slot = layout[selectedCollageImageIndex];
  const rect = slot
    ? getCollageSlotRect(
      slot,
      canvas.width,
      canvas.height,
      getVisibleCollageCount() > 1 ? Math.max(8, Math.round(Math.min(canvas.width, canvas.height) * 0.008)) : 0
    )
    : (hit ? hit.rect : null);

  if (!rect) return;

  ctx.save();
  ctx.fillStyle = 'rgba(59, 130, 246, 0.08)';
  ctx.fillRect(rect.x + 2, rect.y + 2, Math.max(1, rect.w - 4), Math.max(1, rect.h - 4));
  ctx.strokeStyle = 'rgba(59, 130, 246, 0.95)';
  ctx.lineWidth = Math.max(5, Math.round(Math.min(canvas.width, canvas.height) * 0.006));
  ctx.setLineDash([16, 8]);
  ctx.lineDashOffset = -performance.now() / 60;
  ctx.strokeRect(rect.x + 1, rect.y + 1, Math.max(1, rect.w - 2), Math.max(1, rect.h - 2));
  ctx.restore();
}

function drawDragSwapTargetHighlight() {
  if (
    cropMode ||
    dragSwapTargetIndex === null ||
    dragSwapTargetIndex < 0 ||
    dragSwapTargetIndex >= getVisibleCollageCount()
  ) {
    return;
  }

  const rect = getCollageFrameSlotRect(dragSwapTargetIndex);
  if (!rect) return;

  ctx.save();
  ctx.fillStyle = 'rgba(34, 197, 94, 0.24)';
  ctx.fillRect(rect.x + 3, rect.y + 3, Math.max(1, rect.w - 6), Math.max(1, rect.h - 6));
  ctx.strokeStyle = 'rgba(34, 197, 94, 0.98)';
  ctx.lineWidth = Math.max(8, Math.round(Math.min(canvas.width, canvas.height) * 0.01));
  ctx.setLineDash([]);
  ctx.strokeRect(rect.x + 2, rect.y + 2, Math.max(1, rect.w - 4), Math.max(1, rect.h - 4));
  ctx.restore();
}

function draw() {
  if (!imgLoaded || !sourceImage) {
    canvas.width = 300;
    canvas.height = 300;
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(0, 0, 300, 300);
    ctx.fillStyle = '#94A3B8';
    ctx.font = '600 15px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Pilih Foto Dulu', 150, 150);
    return;
  }

  ctx.clearRect(0, 0, canvas.width, canvas.height);

  if (collageImages.length === 1 && selectedLayoutKey === 'auto') {
    ensureCollageFrameTransforms();
    const slotRect = { x: 0, y: 0, w: canvas.width, h: canvas.height };
    const frameTransform = clampFrameTransformToSlot(collageImages[0], slotRect, collageFrameTransforms[0]);
    collageFrameTransforms[0] = frameTransform;
    drawImageCover(ctx, sourceImage, 0, 0, canvas.width, canvas.height, frameTransform);
  } else {
    ctx.drawImage(sourceImage, 0, 0, canvas.width, canvas.height);
  }

  if (!isExportRender) {
    drawSelectedCollageImageOutline();
    drawDragSwapTargetHighlight();
  }

  stamps.forEach((stamp) => {
    if (getStampStyle(stamp) === 'timemark') {
      drawTimemarkStamp(ctx, stamp, canvas.width);
      return;
    }

    const text = buildStampText(stamp);
    if (!text.trim()) return;

    const metrics = getResponsiveStampMetrics(stamp, canvas.width, canvas.height);
    const lineHeight = metrics.fontSize * 1.25;
    const textAlign = getStampTextAlign(stamp);
    const edgePadding = metrics.margin + metrics.boxPadding;
    const maxWidth = getStampMaxWidth(stamp, canvas.width, edgePadding);

    ctx.save();
    ctx.font = getStampFont(stamp, canvas.width, canvas.height);
    const lines = getWrappedTextLines(ctx, text, maxWidth);
    let maxLineWidth = 0;
    lines.forEach((line) => {
      const w = ctx.measureText(line).width;
      if (w > maxLineWidth) maxLineWidth = w;
    });

    const boxX = getAlignedTextStartX(stamp.x, maxLineWidth, textAlign) - metrics.boxPadding;
    const boxY = stamp.y - metrics.fontSize - metrics.boxPadding;
    const boxW = maxLineWidth + (metrics.boxPadding * 2);
    const boxH = (lines.length * lineHeight) + (metrics.boxPadding * 2);

    drawGlassBackdrop(ctx, boxX, boxY, boxW, boxH, metrics.boxPadding);

    ctx.globalAlpha = stamp.opacity / 100;
    ctx.fillStyle = stamp.color || '#ffffff';
    ctx.textAlign = textAlign;

    const shadowSize = Math.max(2, metrics.fontSize / 15);
    ctx.shadowColor = `rgba(0,0,0,${stamp.opacity / 100})`;
    ctx.shadowBlur = shadowSize;
    ctx.shadowOffsetX = shadowSize / 2;
    ctx.shadowOffsetY = shadowSize / 2;

    lines.forEach((line, index) => {
      ctx.fillText(line, stamp.x, stamp.y + (index * lineHeight));
    });
    ctx.restore();
  });

  const selectedStamp = getSelectedStamp();
  if (selectedStamp && !cropMode && !isExportRender) {
    drawSelectedStampOutline(ctx, selectedStamp);
  }

  if (cropMode && !isExportRender) {
    drawCropUI(ctx, canvas, cropRect, viewScale);
  }
}

function renderForExport() {
  isExportRender = true;
  try {
    draw();
  } finally {
    isExportRender = false;
  }
}

function handlePointerDown(clientX, clientY) {
  const pos = getCanvasPointFromClient(clientX, clientY, canvas, viewScale, viewX, viewY);
  dragStartPos = pos;
  dragSwapTargetIndex = null;

  if (cropMode) {
    const hit = getHitRegion(pos.x, pos.y, cropRect, viewScale);
    if (hit) {
      cropAction = hit;
      initialCropRect = { ...cropRect };
    } else {
      cancelCrop();
    }
    return;
  }

  let targetStamp = null;
  for (let i = stamps.length - 1; i >= 0; i--) {
    const bbox = getTextBoundingBox(ctx, stamps[i]);
    if (isPointInTextBoundingBox(pos.x, pos.y, bbox)) {
      targetStamp = stamps[i];
      break;
    }
  }

  if (targetStamp) {
    activeDragStampId = targetStamp.id;
    selectStamp(targetStamp.id, true);
    dragStartPos.offsetX = pos.x - targetStamp.x;
    dragStartPos.offsetY = pos.y - targetStamp.y;
    return;
  }

  const frameHit = getFrameHitAtCanvasPoint(pos);
  if (frameHit) {
    ensureCollageFrameTransforms();
    activeFrameIndex = frameHit.index;
    selectedCollageImageIndex = frameHit.index;
    renderCollageSlots();
    initialFrameTransform = normalizeFrameTransform(collageFrameTransforms[activeFrameIndex]);
    setPanningState(true);
    requestRender();
    return;
  }

  clearCollageSelection();
  setPanningState(true);
  panStartX = clientX;
  panStartY = clientY;
}

function handlePointerMove(clientX, clientY) {
  const pos = getCanvasPointFromClient(clientX, clientY, canvas, viewScale, viewX, viewY);

  if (cropMode && cropAction) {
    if (cropAction === 'move') {
      const dx = pos.x - dragStartPos.x;
      const dy = pos.y - dragStartPos.y;
      cropRect.x = Math.max(0, Math.min(canvas.width - cropRect.w, initialCropRect.x + dx));
      cropRect.y = Math.max(0, Math.min(canvas.height - cropRect.h, initialCropRect.y + dy));
    } else {
      const dx = pos.x - dragStartPos.x;
      const dy = pos.y - dragStartPos.y;
      const original = initialCropRect;

      if (cropAction.includes('n')) {
        cropRect.y = Math.max(0, original.y + dy);
        cropRect.h = Math.max(10, original.h - dy);
      }
      if (cropAction.includes('s')) {
        cropRect.h = Math.max(10, Math.min(canvas.height - cropRect.y, original.h + dy));
      }
      if (cropAction.includes('w')) {
        cropRect.x = Math.max(0, original.x + dx);
        cropRect.w = Math.max(10, original.w - dx);
      }
      if (cropAction.includes('e')) {
        cropRect.w = Math.max(10, Math.min(canvas.width - cropRect.x, original.w + dx));
      }
    }

    requestRender();
    return;
  }

  if (activeDragStampId) {
    const stamp = stamps.find((item) => item.id === activeDragStampId);
    if (!stamp) return;

    stamp.x = pos.x - (dragStartPos.offsetX || 0);
    stamp.y = pos.y - (dragStartPos.offsetY || 0);
    constrainStampTextPosition(ctx, stamp, canvas.width, canvas.height);

    requestRender();
    return;
  }

  if (activeFrameIndex !== null && initialFrameTransform) {
    const frameHit = getFrameHitAtCanvasPoint(pos);
    const nextSwapTargetIndex = frameHit && frameHit.index !== activeFrameIndex
      ? frameHit.index
      : null;

    if (nextSwapTargetIndex !== null) {
      if (dragSwapTargetIndex !== nextSwapTargetIndex) {
        collageFrameTransforms[activeFrameIndex] = { ...initialFrameTransform };
        dragSwapTargetIndex = nextSwapTargetIndex;
        setPanningState(false);
        requestCollageTransformRender();
      }
      return;
    }

    if (dragSwapTargetIndex !== null) {
      dragSwapTargetIndex = null;
      requestRender();

      if (!frameHit || frameHit.index !== activeFrameIndex) {
        return;
      }

      setPanningState(true);
    }

    const dx = pos.x - dragStartPos.x;
    const dy = pos.y - dragStartPos.y;
    applyFrameTransform(activeFrameIndex, {
      scale: initialFrameTransform.scale,
      offsetX: initialFrameTransform.offsetX + dx,
      offsetY: initialFrameTransform.offsetY + dy
    });
    return;
  }

  if (isPanning) {
    const dx = clientX - panStartX;
    const dy = clientY - panStartY;
    viewX += dx;
    viewY += dy;
    panStartX = clientX;
    panStartY = clientY;
    updateTransform();
  }
}

function handlePointerUp() {
  if (cropMode && cropRect) {
    if (cropRect.w < 0) {
      cropRect.x += cropRect.w;
      cropRect.w = Math.abs(cropRect.w);
    }
    if (cropRect.h < 0) {
      cropRect.y += cropRect.h;
      cropRect.h = Math.abs(cropRect.h);
    }
  }

  if (activeDragStampId) {
    const stamp = stamps.find((item) => item.id === activeDragStampId);
    if (stamp) {
      constrainStampTextPosition(ctx, stamp, canvas.width, canvas.height);
      requestRender();
    }
  }

  const swapSourceIndex = activeFrameIndex;
  const swapTargetIndex = dragSwapTargetIndex;
  const shouldSwapFrames = (
    swapSourceIndex !== null &&
    swapTargetIndex !== null &&
    swapTargetIndex !== swapSourceIndex &&
    swapSourceIndex >= 0 &&
    swapTargetIndex >= 0 &&
    swapSourceIndex < collageImages.length &&
    swapTargetIndex < collageImages.length
  );

  if (shouldSwapFrames) {
    ensureCollageFrameTransforms();

    [collageImages[swapSourceIndex], collageImages[swapTargetIndex]] = [
      collageImages[swapTargetIndex],
      collageImages[swapSourceIndex]
    ];
    [collageFrameTransforms[swapSourceIndex], collageFrameTransforms[swapTargetIndex]] = [
      collageFrameTransforms[swapTargetIndex],
      collageFrameTransforms[swapSourceIndex]
    ];

    selectedCollageImageIndex = swapTargetIndex;
    activeFrameIndex = null;
    initialFrameTransform = null;
    pinchFrameIndex = null;
    dragSwapTargetIndex = null;
    activeDragStampId = null;
    cropAction = null;
    initialCropRect = null;
    setPanningState(false);
    delete dragStartPos.offsetX;
    delete dragStartPos.offsetY;

    rebuildCollageSource();
    requestRender();
    return;
  }

  const hadDragSwapTarget = dragSwapTargetIndex !== null;

  cropAction = null;
  initialCropRect = null;
  activeDragStampId = null;
  activeFrameIndex = null;
  initialFrameTransform = null;
  pinchFrameIndex = null;
  dragSwapTargetIndex = null;
  setPanningState(false);
  delete dragStartPos.offsetX;
  delete dragStartPos.offsetY;

  if (hadDragSwapTarget) {
    requestRender();
  }
}

function cancelCrop() {
  if (!cropMode) return;

  cropMode = false;
  cropRect = null;
  cropAction = null;
  if (toggleCropBtn) {
    toggleCropBtn.textContent = 'Potong';
    toggleCropBtn.classList.remove('btn-danger');
    toggleCropBtn.classList.add('btn-secondary');
  }
  requestRender();
}

function getCurrentIsoDateTime() {
  const date = new Date();
  return new Date(date - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

function loadImageFromFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (ev) => {
      const tempImg = new Image();
      tempImg.onload = () => resolve(tempImg);
      tempImg.onerror = reject;
      tempImg.src = ev.target.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function isDesktopFileDropAvailable() {
  return window.matchMedia('(hover: hover) and (pointer: fine)').matches || window.innerWidth > 768;
}

function openAddPhotoPicker() {
  if (addPhotoInput) addPhotoInput.click();
}

function startCanvasTap(clientX, clientY) {
  canvasTapStart = { x: clientX, y: clientY };
  canvasGestureMoved = false;
}

function trackCanvasGesture(clientX, clientY) {
  if (!canvasTapStart) return;

  const distance = Math.hypot(clientX - canvasTapStart.x, clientY - canvasTapStart.y);
  if (distance > 10) canvasGestureMoved = true;
}

function getImageFilesFromDataTransfer(dataTransfer) {
  return Array.from(dataTransfer && dataTransfer.files ? dataTransfer.files : [])
    .filter((file) => file.type.startsWith('image/'));
}

function hasImageFileInDataTransfer(dataTransfer) {
  if (!dataTransfer) return false;

  const items = Array.from(dataTransfer.items || []);
  if (items.length) {
    return items.some((item) => item.kind === 'file' && item.type.startsWith('image/'));
  }

  return getImageFilesFromDataTransfer(dataTransfer).length > 0;
}

function setCanvasDropState(isActive) {
  if (canvasContainer) {
    canvasContainer.classList.toggle('is-drag-over', isActive);
  }
}

async function importDroppedImageFiles(fileList) {
  const files = getImageFilesFromDataTransfer({ files: fileList });
  if (!files.length) return;

  await importImageFilesWithChoice(files);
}

function replaceCollageWithImages(images) {
  collageImages = images;
  selectedCollageImageIndex = images.length ? 0 : null;
  resetCollageFrameTransforms();
  saveOriginalCollageState(collageImages);
  rebuildCollageSource();
  showToast(images.length === 1 ? 'Foto diganti.' : `${images.length} foto berhasil diganti.`, 'success');
}

function appendCollageImages(images) {
  if (!images.length) return;

  const capacity = getActiveFrameCapacity();
  const remainingSlots = Math.max(0, capacity - collageImages.length);
  if (!remainingSlots) {
    alert(`Layout ini sudah penuh (${capacity} foto). Pilih layout lain atau hapus foto lama dulu.`);
    return;
  }

  const nextImages = images.slice(0, remainingSlots);
  if (images.length > remainingSlots) {
    alert(`Sisa frame hanya ${remainingSlots}. Foto selebihnya diabaikan.`);
  }

  const firstAddedIndex = collageImages.length;
  collageImages = [...collageImages, ...nextImages];
  collageFrameTransforms = [
    ...collageFrameTransforms,
    ...nextImages.map(() => getDefaultFrameTransform())
  ];
  selectedCollageImageIndex = firstAddedIndex;
  saveOriginalCollageState(originalCollageImages.length
    ? [...originalCollageImages, ...nextImages]
    : collageImages
  );
  rebuildCollageSource();
  showToast(nextImages.length === 1 ? 'Foto berhasil ditambahkan ke kolase.' : `${nextImages.length} foto berhasil ditambahkan.`, 'success');
}

async function replaceCollageWithFiles(fileList) {
  const files = Array.from(fileList || []).filter((file) => file.type.startsWith('image/'));
  if (!files.length) return;

  const limitedFiles = files.slice(0, COLLAGE_LIMIT);
  if (files.length > COLLAGE_LIMIT) {
    alert(`Maksimal ${COLLAGE_LIMIT} foto untuk kolase. Foto selebihnya diabaikan.`);
  }

  const images = await Promise.all(limitedFiles.map(loadImageFromFile));
  replaceCollageWithImages(images);
}

async function appendCollageWithFiles(fileList) {
  const files = Array.from(fileList || []).filter((file) => file.type.startsWith('image/'));
  if (!files.length) return;

  const capacity = getActiveFrameCapacity();
  const remainingSlots = Math.max(0, capacity - collageImages.length);
  const limitedFiles = files.slice(0, remainingSlots);
  if (!remainingSlots) {
    alert(`Layout ini sudah penuh (${capacity} foto). Pilih layout lain atau hapus foto lama dulu.`);
    return;
  }

  if (files.length > remainingSlots) {
    alert(`Sisa frame hanya ${remainingSlots}. Foto selebihnya diabaikan.`);
  }

  const images = await Promise.all(limitedFiles.map(loadImageFromFile));
  appendCollageImages(images);
}

function appendCapturedImage(imageSource) {
  appendCollageImages([imageSource]);
}

async function importCapturedImageWithChoice(imageSource) {
  const choice = await requestImageImportChoice(1);
  if (choice === 'replace') {
    replaceCollageWithImages([imageSource]);
    return true;
  } else if (choice === 'append') {
    appendCapturedImage(imageSource);
    return true;
  }

  return false;
}

// CANVAS EVENT LISTENERS
if (canvasContainer) {
  canvasContainer.addEventListener('touchstart', (e) => {
    if (e.touches.length === 1) {
      startCanvasTap(e.touches[0].clientX, e.touches[0].clientY);
    } else {
      canvasGestureMoved = true;
    }

    if (!imgLoaded) return;

    if (e.touches.length === 2) {
      e.preventDefault();
      initialPinchDist = getDist(e.touches);
      initialScale = viewScale;
      const midpointX = (e.touches[0].clientX + e.touches[1].clientX) / 2;
      const midpointY = (e.touches[0].clientY + e.touches[1].clientY) / 2;
      const midpoint = getCanvasPointFromClient(midpointX, midpointY, canvas, viewScale, viewX, viewY);
      const frameHit = getFrameHitAtCanvasPoint(midpoint);
      pinchFrameIndex = frameHit ? frameHit.index : null;
      initialFrameScale = pinchFrameIndex !== null
        ? normalizeFrameTransform(collageFrameTransforms[pinchFrameIndex]).scale
        : 1;
    } else if (e.touches.length === 1) {
      handlePointerDown(e.touches[0].clientX, e.touches[0].clientY);
    }
  }, { passive: false });

  canvasContainer.addEventListener('touchmove', (e) => {
    if (e.touches.length !== 1) {
      canvasGestureMoved = true;
    } else {
      trackCanvasGesture(e.touches[0].clientX, e.touches[0].clientY);
    }

    if (!imgLoaded) return;
    e.preventDefault();

    if (e.touches.length === 2) {
      const currentDist = getDist(e.touches);
      const midpointX = (e.touches[0].clientX + e.touches[1].clientX) / 2;
      const midpointY = (e.touches[0].clientY + e.touches[1].clientY) / 2;
      const midpoint = getCanvasPointFromClient(midpointX, midpointY, canvas, viewScale, viewX, viewY);
      const scaleFactor = currentDist / initialPinchDist;

      if (pinchFrameIndex !== null) {
        const nextScale = Math.min(Math.max(initialFrameScale * scaleFactor, 1), 5);
        applyFrameTransform(pinchFrameIndex, { scale: nextScale });
      } else {
        applyZoom(initialScale * scaleFactor, midpointX, midpointY);
      }
    } else if (e.touches.length === 1) {
      handlePointerMove(e.touches[0].clientX, e.touches[0].clientY);
    }
  }, { passive: false });

  canvasContainer.addEventListener('touchend', (e) => {
    if (!e.touches.length) {
      handlePointerUp();
    }
  });

  canvasContainer.addEventListener('touchcancel', () => {
    handlePointerUp();
  });

  canvasContainer.addEventListener('mousedown', (e) => {
    if (e.button !== 0) return;
    startCanvasTap(e.clientX, e.clientY);
    if (!imgLoaded) return;
    handlePointerDown(e.clientX, e.clientY);
  });

  canvasContainer.addEventListener('click', () => {
    if (!window.matchMedia('(max-width: 768px)').matches) return;

    if (canvasGestureMoved) {
      canvasTapStart = null;
      canvasGestureMoved = false;
      return;
    }

    canvasTapStart = null;
    if (!imgLoaded) {
      openAddPhotoPicker();
    }
  });

  canvasContainer.addEventListener('wheel', (e) => {
    if (!imgLoaded) return;

    e.preventDefault();
    const zoomStep = e.deltaY < 0 ? 1.12 : 0.9;
    const pos = getCanvasPointFromClient(e.clientX, e.clientY, canvas, viewScale, viewX, viewY);
    const frameHit = getFrameHitAtCanvasPoint(pos);
    if (frameHit && zoomFrameAtPoint(frameHit.index, zoomStep, pos)) {
      return;
    }

    applyZoom(viewScale * zoomStep, e.clientX, e.clientY);
  }, { passive: false });

  canvasContainer.addEventListener('dragenter', (e) => {
    if (!isDesktopFileDropAvailable() || !hasImageFileInDataTransfer(e.dataTransfer)) return;

    e.preventDefault();
    canvasDragDepth += 1;
    setCanvasDropState(true);
  });

  canvasContainer.addEventListener('dragover', (e) => {
    if (!isDesktopFileDropAvailable() || !hasImageFileInDataTransfer(e.dataTransfer)) return;

    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    setCanvasDropState(true);
  });

  canvasContainer.addEventListener('dragleave', (e) => {
    if (!isDesktopFileDropAvailable() || (!canvasDragDepth && !hasImageFileInDataTransfer(e.dataTransfer))) return;

    e.preventDefault();
    canvasDragDepth = Math.max(0, canvasDragDepth - 1);
    if (!canvasDragDepth) {
      setCanvasDropState(false);
    }
  });

  canvasContainer.addEventListener('drop', async (e) => {
    if (!isDesktopFileDropAvailable() || !hasImageFileInDataTransfer(e.dataTransfer)) {
      canvasDragDepth = 0;
      setCanvasDropState(false);
      return;
    }

    e.preventDefault();
    canvasDragDepth = 0;
    setCanvasDropState(false);

    try {
      await importDroppedImageFiles(e.dataTransfer.files);
    } catch (err) {
      console.error('Gagal memuat foto dari drag-and-drop:', err);
      alert('Foto gagal dimuat. Coba seret file gambar lain.');
    }
  });
}

window.addEventListener('mousemove', (e) => {
  trackCanvasGesture(e.clientX, e.clientY);
  if (!imgLoaded) return;
  if (e.buttons === 1) {
    handlePointerMove(e.clientX, e.clientY);
  }
});

window.addEventListener('mouseup', handlePointerUp);

// Photo input change listener
if (addPhotoInput) {
  addPhotoInput.addEventListener('change', async (e) => {
    try {
      await importImageFilesWithChoice(e.target.files);
    } catch (err) {
      console.error('Gagal menambah foto:', err);
      alert('Foto gagal dimuat. Coba pilih file lain.');
    } finally {
      addPhotoInput.value = '';
    }
  });
}

// Camera Setup
setupCameraEvents(
  openCameraBtn,
  closeCamBtn,
  shutterBtn,
  switchCamBtn,
  rotateCamBtn,
  cameraVideo,
  cameraModal,
  async (canvasSource) => {
    const imported = await importCapturedImageWithChoice(canvasSource);
    if (!imported) return;
    if (dtInput) dtInput.value = getCurrentIsoDateTime();
    syncSelectedStampFromControls();
  }
);

// Rotate Button Listener
if (rotateBtn) {
  rotateBtn.addEventListener('click', () => {
    if (!imgLoaded || !sourceImage) return;
    const originalText = rotateBtn.textContent;
    rotateBtn.textContent = '⏳';

    requestAnimationFrame(() => {
      const w = getSourceWidth(sourceImage, isUsingCanvasSource);
      const h = getSourceHeight(sourceImage, isUsingCanvasSource);
      const tempCanvas = document.createElement('canvas');
      tempCanvas.width = h;
      tempCanvas.height = w;

      const tempCtx = tempCanvas.getContext('2d');
      tempCtx.translate(tempCanvas.width / 2, tempCanvas.height / 2);
      tempCtx.rotate(90 * Math.PI / 180);
      tempCtx.drawImage(sourceImage, -w / 2, -h / 2);

      collageImages = [tempCanvas];
      selectedCollageImageIndex = 0;
      resetCollageFrameTransforms();
      rebuildCollageSource();

      if (cropMode) {
        cancelCrop();
      }

      rotateBtn.textContent = originalText;
    });
  });
}

// Crop Button Listener
if (toggleCropBtn) {
  toggleCropBtn.addEventListener('click', () => {
    if (!imgLoaded || !sourceImage) return;
    if (cropMode) {
      if (cropRect && cropRect.w > 10 && cropRect.h > 10) {
        const croppedCanvas = applyCrop(sourceImage, isUsingCanvasSource, cropRect);
        if (croppedCanvas) {
          collageImages = [croppedCanvas];
          selectedCollageImageIndex = 0;
          resetCollageFrameTransforms();
          rebuildCollageSource();
        }
      }

      cropMode = false;
      toggleCropBtn.textContent = 'Potong';
      toggleCropBtn.classList.remove('btn-danger');
      toggleCropBtn.classList.add('btn-secondary');
    } else {
      cropMode = true;
      cropRect = {
        x: canvas.width * 0.1,
        y: canvas.height * 0.1,
        w: canvas.width * 0.8,
        h: canvas.height * 0.8
      };
      toggleCropBtn.textContent = 'Terapkan';
      toggleCropBtn.classList.remove('btn-secondary');
      toggleCropBtn.classList.add('btn-danger');
    }

    requestRender();
  });
}

// Adjust Size Helper
function adjustSize(val) {
  if (!sizeSlider) return;
  let current = parseInt(sizeSlider.value, 10);
  let nextValue = current + val;
  if (nextValue < 20) nextValue = 20;
  if (nextValue > 300) nextValue = 300;

  sizeSlider.value = nextValue;
  if (sizeValDisplay) sizeValDisplay.textContent = `${nextValue}px`;
  syncSelectedStampFromControls();
}
window.adjustSize = adjustSize;

// Input and Slider Listeners
if (sizeSlider) sizeSlider.addEventListener('input', syncSelectedStampFromControls);
if (opacitySlider) opacitySlider.addEventListener('input', syncSelectedStampFromControls);
if (showDateToggle) showDateToggle.addEventListener('change', syncSelectedStampFromControls);
if (dtInput) dtInput.addEventListener('input', syncSelectedStampFromControls);
if (fontSelect) fontSelect.addEventListener('change', syncSelectedStampFromControls);
if (stampStyleSelect) stampStyleSelect.addEventListener('change', syncSelectedStampFromControls);
if (fontColor) fontColor.addEventListener('input', syncSelectedStampFromControls);

if (locInput) {
  locInput.addEventListener('input', () => {
    const stamp = getSelectedStamp();
    if (!stamp) return;
    stamp.location = locInput.value.trim();
    constrainStampTextPosition(ctx, stamp, canvas.width, canvas.height);
    requestRender();
  });
}

document.addEventListener('reko:location-updated', (event) => {
  const stamp = getSelectedStamp();
  if (!stamp) return;
  stamp.location = (event.detail && event.detail.value ? event.detail.value : '').trim();
  constrainStampTextPosition(ctx, stamp, canvas.width, canvas.height);
  requestRender();
});

if (stampSelect) {
  stampSelect.addEventListener('change', (e) => {
    selectStamp(e.target.value, true);
  });
}

// Alignment Buttons
alignButtons.forEach((button) => {
  button.addEventListener('click', () => {
    const stamp = getSelectedStamp();
    if (!stamp) return;

    const nextPreset = button.dataset.position || 'left';
    stamp.positionPreset = nextPreset;
    stamp.textAlign = nextPreset;
    moveStampToPreset(stamp, nextPreset);
    syncAlignButtons(stamp);
    requestRender();
  });
});

if (addStampBtn) addStampBtn.addEventListener('click', addStamp);
if (deleteStampBtn) deleteStampBtn.addEventListener('click', deleteSelectedStamp);

if (replaceImageChoice) {
  replaceImageChoice.addEventListener('click', () => resolveImageImportChoice('replace'));
}

if (appendImageChoice) {
  appendImageChoice.addEventListener('click', () => {
    if (appendImageChoice.disabled) return;
    resolveImageImportChoice('append');
  });
}

if (cancelImageChoice) {
  cancelImageChoice.addEventListener('click', () => resolveImageImportChoice('cancel'));
}

if (collageSlotList) {
  collageSlotList.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-action]');
    if (!button) return;

    const index = parseInt(button.dataset.index, 10);
    if (Number.isNaN(index)) return;

    if (button.dataset.action === 'select') {
      selectCollageImage(index);
      return;
    }

    if (button.dataset.action === 'delete') {
      if (!confirm(`Hapus Foto ${index + 1} dari kolase?`)) return;
      removeCollageImageAt(index);
    }
  });
}

if (resetViewBtn) {
  resetViewBtn.addEventListener('click', () => {
    resetImageAdjustments();
  });
}

if (clearBtn) {
  clearBtn.addEventListener('click', () => {
    if (!confirm('Hapus foto ini?')) return;

    collageImages = [];
    collageFrameTransforms = [];
    originalCollageImages = [];
    originalSelectedLayoutKey = selectedLayoutKey;
    selectedCollageImageIndex = null;
    sourceImage = null;
    isUsingCanvasSource = false;
    imgLoaded = false;
    cropMode = false;
    cropRect = null;
    activeFrameIndex = null;
    initialFrameTransform = null;
    pinchFrameIndex = null;
    dragSwapTargetIndex = null;
    setPanningState(false);
    resetViewport();

    ensureStampState();
    syncControlsFromStamp(getSelectedStamp());
    updateCollageInfo();
    requestRender();
    showToast('Semua foto dihapus.', 'success');
  });
}

// Download Buttons
const downloadButtons = Array.from(document.querySelectorAll('[data-save-photo], #downloadFinal'));
downloadButtons.forEach((downloadButton) => {
  downloadButton.addEventListener('click', async () => {
    if (!imgLoaded) return alert('Belum ada foto untuk disimpan!');
    clearStampSelection();
    clearCollageSelection();
    renderForExport();
    await savePhoto(canvas, filePrefixInput, fileCounterInput, dirHandle, filenamePreview, downloadButton);
    requestRender();
  });
});

// PWA Installation
if (installBtn) {
  installBtn.addEventListener('click', async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    const choiceResult = await deferredPrompt.userChoice;
    deferredPrompt = null;
    installBtn.style.display = 'none';
    if (choiceResult.outcome === 'accepted') {
      console.log('Pengguna menerima pemasangan aplikasi.');
    } else {
      console.log('Pengguna menolak pemasangan aplikasi.');
    }
  });
}

window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  deferredPrompt = event;
  if (installBtn) {
    installBtn.style.display = 'block';
  }
});

window.addEventListener('appinstalled', () => {
  console.log('Aplikasi berhasil dipasang.');
  if (installBtn) {
    installBtn.style.display = 'none';
  }
});

// Setup Location & Storage
setupLocationInput(locInput, suggestionsBox, gpsFollowBtn);
setupGPSButton(gpsBtn, gpsFollowBtn);
setupMapButton(mapBtn, mapModal, closeMapBtn, gpsFollowBtn);

setupStorageModal(
  storageBtn,
  storageModal,
  document.getElementById('pickDirBtn'),
  clearDirBtn,
  document.getElementById('saveSettingsBtn'),
  document.getElementById('cancelSettingsBtn'),
  filePrefixInput,
  fileCounterInput,
  filenamePreview,
  dirStatus,
  storageInfo,
  activeFolderLabel
);

(async function restoreSettings() {
  try {
    await restoreStorageSettings(filePrefixInput, fileCounterInput, dirStatus, storageInfo, activeFolderLabel, clearDirBtn);
  } catch (err) {
    console.error('Gagal memuat pengaturan storage:', err);
  }
})();

window.addEventListener('resize', () => {
  if (!imgLoaded || !sourceImage) return;
  setupHighResCanvas(canvas, ctx, sourceImage, isUsingCanvasSource, MAX_DIMENSION);
  resetViewport();
  requestRender();
});

// Initial Bootstrap
ensureStampState();
syncControlsFromStamp(stamps[0]);
updateCollageInfo();
requestRender();
