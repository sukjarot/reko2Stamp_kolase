/* ===========================
   CANVAS UTILITIES & DRAWING FUNCTIONS
   ============================ */

const VISUAL_HANDLE_SIZE = 30;
const TOUCH_HANDLE_SIZE = 80;
const MAX_DIMENSION = 4096;
const MAX_FILE_SIZE = 4 * 1024 * 1024;
// [UPDATED]
const COLLAGE_LIMIT = 3;
const COLLAGE_MAX_DIMENSION = 3072;

// [ADDED]
const COLLAGE_LAYOUT_PRESETS = {
  2: {
    vertical: [
      { x: 0, y: 0, w: 1, h: 0.5 },
      { x: 0, y: 0.5, w: 1, h: 0.5 }
    ],
    horizontal: [
      { x: 0, y: 0, w: 0.5, h: 1 },
      { x: 0.5, y: 0, w: 0.5, h: 1 }
    ]
  },

  3: {
    top1_bottom2: [
      { x: 0, y: 0, w: 1, h: 0.5 },
      { x: 0, y: 0.5, w: 0.5, h: 0.5 },
      { x: 0.5, y: 0.5, w: 0.5, h: 0.5 }
    ],

    top2_bottom1: [
      { x: 0, y: 0, w: 0.5, h: 0.5 },
      { x: 0.5, y: 0, w: 0.5, h: 0.5 },
      { x: 0, y: 0.5, w: 1, h: 0.5 }
    ],

    left_big_right2: [
      { x: 0, y: 0, w: 0.6, h: 1 },
      { x: 0.6, y: 0, w: 0.4, h: 0.5 },
      { x: 0.6, y: 0.5, w: 0.4, h: 0.5 }
    ],

    vertical_3: [
      { x: 0, y: 0, w: 1, h: 1 / 3 },
      { x: 0, y: 1 / 3, w: 1, h: 1 / 3 },
      { x: 0, y: 2 / 3, w: 1, h: 1 / 3 }
    ]
  }
};

// [ADDED] Config-based collage layouts.
const layouts = {
  grid1: [
    { x: 0, y: 0, w: 1, h: 1 }
  ],
  grid2: [
    { x: 0, y: 0, w: 0.5, h: 1 },
    { x: 0.5, y: 0, w: 0.5, h: 1 }
  ],
  grid3: [
    { x: 0, y: 0, w: 1, h: 0.56 },
    { x: 0, y: 0.56, w: 0.5, h: 0.44 },
    { x: 0.5, y: 0.56, w: 0.5, h: 0.44 }
  ],
  grid4: [
    { x: 0, y: 0, w: 0.5, h: 0.5 },
    { x: 0.5, y: 0, w: 0.5, h: 0.5 },
    { x: 0, y: 0.5, w: 0.5, h: 0.5 },
    { x: 0.5, y: 0.5, w: 0.5, h: 0.5 }
  ],
  grid5: [
    { x: 0, y: 0, w: 0.5, h: 0.5 },
    { x: 0.5, y: 0, w: 0.5, h: 0.5 },
    { x: 0, y: 0.5, w: 1 / 3, h: 0.5 },
    { x: 1 / 3, y: 0.5, w: 1 / 3, h: 0.5 },
    { x: 2 / 3, y: 0.5, w: 1 / 3, h: 0.5 }
  ]
};

function getSourceWidth(sourceImage, isUsingCanvasSource) {
  if (!sourceImage) return 0;
  return isUsingCanvasSource ? sourceImage.width : sourceImage.naturalWidth;
}

function getSourceHeight(sourceImage, isUsingCanvasSource) {
  if (!sourceImage) return 0;
  return isUsingCanvasSource ? sourceImage.height : sourceImage.naturalHeight;
}

function buildStampText(stamp) {
  if (!stamp) return '';

  let text = '';
  if (stamp.showDate) {
    const dt = new Date(stamp.dateTime);
    if (!isNaN(dt)) {
      const pad = (n) => n.toString().padStart(2, '0');
      text += `${pad(dt.getDate())}/${pad(dt.getMonth() + 1)}/${dt.getFullYear()} ${pad(dt.getHours())}:${pad(dt.getMinutes())}`;
    }
  }

  const loc = (stamp.location || '').trim();
  if (loc) {
    if (text) text += '\n';
    text += loc;
  }

  return text;
}

function getWrappedTextLines(ctx, text, maxWidth) {
  const width = Math.max(1, maxWidth);
  const lines = [];

  text.split('\n').forEach((paragraph) => {
    const words = paragraph.trim().split(/\s+/).filter(Boolean);
    if (!words.length) {
      lines.push('');
      return;
    }

    let line = '';
    words.forEach((word) => {
      const candidate = line ? `${line} ${word}` : word;
      if (ctx.measureText(candidate).width <= width) {
        line = candidate;
        return;
      }

      if (line) {
        lines.push(line);
        line = '';
      }

      if (ctx.measureText(word).width <= width) {
        line = word;
        return;
      }

      let segment = '';
      Array.from(word).forEach((character) => {
        const nextSegment = segment + character;
        if (segment && ctx.measureText(nextSegment).width > width) {
          lines.push(segment);
          segment = character;
        } else {
          segment = nextSegment;
        }
      });
      line = segment;
    });

    if (line) lines.push(line);
  });

  return lines;
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
  const lines = getWrappedTextLines(ctx, text, maxWidth);
  for (let i = 0; i < lines.length; i++) {
    ctx.fillText(lines[i], x, y + (i * lineHeight));
  }
  return lines;
}

// [UPDATED] Responsive metrics based on internal canvas dimensions (ignores CSS styles/transforms).
function getResponsiveStampMetrics(stamp, canvasWidth, canvasHeight) {
  const safeWidth = Number(canvasWidth) || 0;
  const safeHeight = Number(canvasHeight) || 0;
  const baseSize = safeWidth && safeHeight
    ? Math.min(safeWidth, safeHeight)
    : (safeWidth || safeHeight || 1200);
  const scaleFactor = ((stamp && Number(stamp.size)) || 80) / 80;
  const fontSize = Math.max(12, Math.round(baseSize * 0.032 * scaleFactor));
  const margin = Math.round(baseSize * 0.03);
  const boxPadding = Math.round(baseSize * 0.015);
  const maxWidth = safeWidth ? Math.max(40, safeWidth * 0.70) : 40;

  return { baseSize, scaleFactor, fontSize, margin, boxPadding, maxWidth };
}

// [UPDATED] Use the selected font with Arial/sans-serif fallback and responsive sizing.
function getStampFont(stamp, canvasWidth, canvasHeight) {
  const fontSize = (canvasWidth || canvasHeight)
    ? getResponsiveStampMetrics(stamp, canvasWidth, canvasHeight).fontSize
    : ((stamp && stamp.size) || 80);
  return `bold ${fontSize}px "${(stamp && stamp.fontFamily) || 'Arial'}", Arial, sans-serif`;
}

function clampValue(value, min, max) {
  if (max < min) return (min + max) / 2;
  return Math.min(Math.max(value, min), max);
}

function getStampTextAlign(stamp) {
  const align = stamp && stamp.textAlign;
  return align === 'center' || align === 'right' ? align : 'left';
}

function getAlignedTextStartX(anchorX, textWidth, textAlign) {
  if (textAlign === 'center') return anchorX - (textWidth / 2);
  if (textAlign === 'right') return anchorX - textWidth;
  return anchorX;
}

function getStampMaxWidth(stamp, canvasWidth, padding = 20) {
  if (!canvasWidth) return 40;
  const availableWidth = Math.max(40, canvasWidth - (padding * 2));
  const responsiveMaxWidth = canvasWidth * 0.70;
  return Math.min(responsiveMaxWidth, availableWidth);
}

function getStampStyle(stamp) {
  return stamp && stamp.style === 'timemark' ? 'timemark' : 'classic';
}

function getTimemarkParts(stamp) {
  const days = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
  let timeStr = '';
  let dateStr = '';
  let dayStr = '';

  if (stamp && stamp.showDate) {
    const dt = new Date(stamp.dateTime);
    if (!isNaN(dt)) {
      const pad = (n) => n.toString().padStart(2, '0');
      timeStr = `${pad(dt.getHours())}:${pad(dt.getMinutes())}`;
      dateStr = `${pad(dt.getDate())}/${pad(dt.getMonth() + 1)}/${dt.getFullYear()}`;
      dayStr = days[dt.getDay()];
    }
  }

  return {
    timeStr,
    dateStr,
    dayStr,
    location: ((stamp && stamp.location) || '').trim()
  };
}

function getTimemarkLayout(ctx, stamp, canvasWidth, canvasHeight) {
  const parts = getTimemarkParts(stamp);
  const hasHeader = !!parts.timeStr;
  const hasLocation = !!parts.location;
  if (!hasHeader && !hasLocation) return null;

  const safeWidth = canvasWidth || (ctx && ctx.canvas ? ctx.canvas.width : 0);
  const safeHeight = canvasHeight || (ctx && ctx.canvas ? ctx.canvas.height : 0);
  const metrics = getResponsiveStampMetrics(stamp, safeWidth, safeHeight);
  const baseSize = metrics.fontSize;
  const fontFamily = stamp.fontFamily || 'Arial';
  const timeFontSize = Math.round(baseSize * 1.15);
  const metaFontSize = Math.max(12, Math.round(baseSize * 0.42));
  const locFontSize = Math.max(12, Math.round(baseSize * 0.45));
  const locLineHeight = locFontSize * 1.3;
  const lineThickness = Math.max(2, Math.round(baseSize * 0.055));
  const dividerGap = Math.max(8, Math.round(baseSize * 0.22));
  const locGapTop = hasHeader && hasLocation ? Math.max(10, Math.round(baseSize * 0.35)) : 0;

  const timeFont = `bold ${timeFontSize}px "${fontFamily}", Arial, sans-serif`;
  const metaFont = `600 ${metaFontSize}px "${fontFamily}", Arial, sans-serif`;
  const locFont = `600 ${locFontSize}px "${fontFamily}", Arial, sans-serif`;

  ctx.save();
  let timeWidth = 0;
  let metaWidth = 0;
  let headerWidth = 0;
  if (hasHeader) {
    ctx.font = timeFont;
    timeWidth = ctx.measureText(parts.timeStr).width;
    ctx.font = metaFont;
    metaWidth = Math.max(
      ctx.measureText(parts.dateStr).width,
      ctx.measureText(parts.dayStr).width
    );
    headerWidth = timeWidth + dividerGap + lineThickness + dividerGap + metaWidth;
  }

  let locLines = [];
  let maxLocWidth = 0;
  if (hasLocation) {
    ctx.font = locFont;
    const edgePadding = metrics.margin + metrics.boxPadding;
    locLines = getWrappedTextLines(ctx, parts.location, getStampMaxWidth(stamp, safeWidth, edgePadding));
    locLines.forEach((line) => {
      const w = ctx.measureText(line).width;
      if (w > maxLocWidth) maxLocWidth = w;
    });
  }
  ctx.restore();

  const totalWidth = Math.max(headerWidth, maxLocWidth);
  const headerHeight = hasHeader ? timeFontSize : 0;
  const locHeight = locLines.length * locLineHeight;
  const totalHeight = headerHeight + locGapTop + locHeight;

  return {
    parts,
    hasHeader,
    hasLocation,
    baseSize,
    margin: metrics.margin,
    boxPadding: metrics.boxPadding,
    timeFontSize,
    metaFontSize,
    locFontSize,
    locLineHeight,
    lineThickness,
    dividerGap,
    locGapTop,
    timeFont,
    metaFont,
    locFont,
    timeWidth,
    metaWidth,
    headerWidth,
    headerHeight,
    locLines,
    totalWidth,
    totalHeight
  };
}

// [ADDED] Native Canvas 2D glassmorphism backdrop (baked into exported images).
function drawGlassBackdrop(ctx, x, y, w, h, boxPadding = 16) {
  if (!ctx || w <= 0 || h <= 0) return;

  const radius = Math.max(8, Math.round(boxPadding * 0.85));
  const blurPx = Math.max(6, Math.round(boxPadding * 0.75));
  const borderWidth = Math.max(1, Math.min(3, boxPadding * 0.08));

  ctx.save();
  buildRoundedRectPath(ctx, x, y, w, h, radius);
  ctx.clip();

  // Frosted blur of the already-rendered canvas region beneath the backdrop
  const canSnapshot = typeof document !== 'undefined' && ctx.canvas && ctx.canvas.width > 0 && ctx.canvas.height > 0;
  if (canSnapshot) {
    const sx = Math.max(0, Math.floor(x - blurPx));
    const sy = Math.max(0, Math.floor(y - blurPx));
    const sw = Math.min(ctx.canvas.width - sx, Math.ceil(w + (blurPx * 2)));
    const sh = Math.min(ctx.canvas.height - sy, Math.ceil(h + (blurPx * 2)));

    if (sw > 0 && sh > 0) {
      const snapCanvas = document.createElement('canvas');
      snapCanvas.width = sw;
      snapCanvas.height = sh;
      const snapCtx = snapCanvas.getContext('2d');
      if (snapCtx) {
        snapCtx.drawImage(ctx.canvas, sx, sy, sw, sh, 0, 0, sw, sh);
        ctx.save();
        if ('filter' in ctx) {
          ctx.filter = `blur(${blurPx}px) saturate(135%)`;
        }
        ctx.drawImage(snapCanvas, sx, sy, sw, sh);
        ctx.restore();
      }
    }
  }

  // Translucent dark-glass gradient tint for crisp text legibility on bright/dark photos
  const tintGrad = ctx.createLinearGradient(x, y, x, y + h);
  tintGrad.addColorStop(0, 'rgba(255, 255, 255, 0.22)');
  tintGrad.addColorStop(0.18, 'rgba(15, 23, 42, 0.36)');
  tintGrad.addColorStop(1, 'rgba(15, 23, 42, 0.50)');
  ctx.fillStyle = tintGrad;
  ctx.fillRect(x, y, w, h);

  ctx.restore();

  // Subtle glass border & outer elevation shadow
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.22)';
  ctx.shadowBlur = Math.max(6, Math.round(boxPadding * 0.9));
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = Math.max(2, Math.round(boxPadding * 0.25));
  buildRoundedRectPath(ctx, x, y, w, h, radius);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.38)';
  ctx.lineWidth = borderWidth;
  ctx.stroke();
  ctx.restore();
}

function drawTimemarkStamp(ctx, stamp, canvasWidth) {
  const safeHeight = ctx && ctx.canvas ? ctx.canvas.height : 0;
  const layout = getTimemarkLayout(ctx, stamp, canvasWidth, safeHeight);
  if (!layout) return;

  const textAlign = getStampTextAlign(stamp);
  const blockTop = stamp.y - layout.baseSize;
  const headerStartX = getAlignedTextStartX(stamp.x, layout.headerWidth, textAlign);
  const textColor = stamp.color || '#ffffff';
  const alpha = (stamp.opacity ?? 90) / 100;
  const shadowSize = Math.max(2, layout.baseSize / 15);
  const boxX = getAlignedTextStartX(stamp.x, layout.totalWidth, textAlign) - layout.boxPadding;
  const boxY = blockTop - layout.boxPadding;
  const boxW = layout.totalWidth + (layout.boxPadding * 2);
  const boxH = layout.totalHeight + (layout.boxPadding * 2);

  drawGlassBackdrop(ctx, boxX, boxY, boxW, boxH, layout.boxPadding);

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = textColor;
  ctx.textBaseline = 'alphabetic';

  if (layout.hasHeader) {
    const timeBaselineY = blockTop + (layout.timeFontSize * 0.92);
    const dividerTopY = blockTop + (layout.timeFontSize * 0.08);
    const dividerHeight = Math.max(4, timeBaselineY - dividerTopY);
    const dividerX = headerStartX + layout.timeWidth + layout.dividerGap;
    const metaStartX = dividerX + layout.lineThickness + layout.dividerGap;

    ctx.shadowColor = `rgba(0,0,0,${alpha})`;
    ctx.shadowBlur = shadowSize;
    ctx.shadowOffsetX = shadowSize / 2;
    ctx.shadowOffsetY = shadowSize / 2;

    ctx.font = layout.timeFont;
    ctx.textAlign = 'left';
    ctx.fillText(layout.parts.timeStr, headerStartX, timeBaselineY);

    ctx.font = layout.metaFont;
    ctx.fillText(layout.parts.dateStr, metaStartX, blockTop + (layout.timeFontSize * 0.42));
    ctx.fillText(layout.parts.dayStr, metaStartX, blockTop + (layout.timeFontSize * 0.88));

    // Vertical divider: Pure white (#FFFFFF) + thin black drop shadow
    ctx.save();
    ctx.fillStyle = '#FFFFFF';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.7)';
    ctx.shadowBlur = 3;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 1;
    ctx.fillRect(dividerX, dividerTopY, layout.lineThickness, dividerHeight);
    ctx.restore();
  }

  if (layout.locLines.length) {
    ctx.font = layout.locFont;
    ctx.fillStyle = textColor;
    ctx.textAlign = textAlign;
    ctx.shadowColor = `rgba(0,0,0,${alpha})`;
    ctx.shadowBlur = shadowSize;
    ctx.shadowOffsetX = shadowSize / 2;
    ctx.shadowOffsetY = shadowSize / 2;

    const locStartY = blockTop + layout.headerHeight + layout.locGapTop + layout.locFontSize;
    layout.locLines.forEach((line, index) => {
      ctx.fillText(line, stamp.x, locStartY + (index * layout.locLineHeight));
    });
  }

  ctx.restore();
}

function getTextBoundingBox(ctx, stamp) {
  if (!ctx || !stamp) return null;

  if (getStampStyle(stamp) === 'timemark') {
    const layout = getTimemarkLayout(ctx, stamp, ctx.canvas.width, ctx.canvas.height);
    if (!layout) return null;
    const textAlign = getStampTextAlign(stamp);
    return {
      x: getAlignedTextStartX(stamp.x, layout.totalWidth, textAlign),
      y: stamp.y - layout.baseSize,
      w: layout.totalWidth,
      h: layout.totalHeight
    };
  }

  const text = buildStampText(stamp);
  if (!text.trim()) return null;

  const metrics = getResponsiveStampMetrics(stamp, ctx.canvas.width, ctx.canvas.height);
  const lineHeight = metrics.fontSize * 1.25;
  const textAlign = getStampTextAlign(stamp);
  const edgePadding = metrics.margin + metrics.boxPadding;

  ctx.save();
  ctx.font = getStampFont(stamp, ctx.canvas.width, ctx.canvas.height);
  const lines = getWrappedTextLines(ctx, text, getStampMaxWidth(stamp, ctx.canvas.width, edgePadding));

  let maxWidth = 0;
  lines.forEach((line) => {
    const textMetrics = ctx.measureText(line);
    if (textMetrics.width > maxWidth) maxWidth = textMetrics.width;
  });

  ctx.restore();

  return {
    x: getAlignedTextStartX(stamp.x, maxWidth, textAlign),
    y: stamp.y - metrics.fontSize,
    w: maxWidth,
    h: lines.length * lineHeight
  };
}

function isPointInTextBoundingBox(posX, posY, bbox, padding = 40) {
  if (!bbox) return false;

  return (
    posX >= bbox.x - padding &&
    posX <= bbox.x + bbox.w + padding &&
    posY >= bbox.y - padding &&
    posY <= bbox.y + bbox.h + padding
  );
}

function isPointInTextArea(posX, posY, ctx, stamp) {
  const bbox = getTextBoundingBox(ctx, stamp);
  return isPointInTextBoundingBox(posX, posY, bbox);
}

function getTopStampAtPosition(posX, posY, ctx, stamps) {
  for (let i = stamps.length - 1; i >= 0; i--) {
    const bbox = getTextBoundingBox(ctx, stamps[i]);
    if (isPointInTextBoundingBox(posX, posY, bbox)) {
      return stamps[i];
    }
  }
  return null;
}

function drawSelectedStampOutline(ctx, stamp) {
  const bbox = getTextBoundingBox(ctx, stamp);
  if (!bbox) return;

  const metrics = getResponsiveStampMetrics(stamp, ctx.canvas.width, ctx.canvas.height);
  const outlinePad = metrics.boxPadding + Math.max(4, Math.round(metrics.fontSize * 0.15));
  const flash = (Math.sin(performance.now() / 130) + 1) / 2;
  const alpha = 0.35 + (flash * 0.65);
  const glowAlpha = 0.25 + (flash * 0.35);

  ctx.save();
  ctx.strokeStyle = `rgba(255, 255, 255, ${glowAlpha})`;
  ctx.lineWidth = Math.max(4, metrics.fontSize * 0.11);
  ctx.setLineDash([]);
  ctx.strokeRect(bbox.x - outlinePad, bbox.y - outlinePad, bbox.w + (outlinePad * 2), bbox.h + (outlinePad * 2));

  ctx.strokeStyle = `rgba(59, 130, 246, ${alpha})`;
  ctx.lineWidth = Math.max(2, metrics.fontSize * 0.05);
  ctx.setLineDash([10, 6]);
  ctx.lineDashOffset = -performance.now() / 70;
  ctx.strokeRect(bbox.x - outlinePad, bbox.y - outlinePad, bbox.w + (outlinePad * 2), bbox.h + (outlinePad * 2));
  ctx.restore();
}

function getHitRegion(x, y, cropRect, viewScale) {
  if (!cropRect) return null;

  const hitSize = TOUCH_HANDLE_SIZE / viewScale;
  const halfHit = hitSize / 2;

  const l = cropRect.x;
  const cX = cropRect.x + cropRect.w / 2;
  const r = cropRect.x + cropRect.w;
  const t = cropRect.y;
  const cY = cropRect.y + cropRect.h / 2;
  const b = cropRect.y + cropRect.h;

  const check = (tx, ty) => (
    x >= tx - halfHit && x <= tx + halfHit &&
    y >= ty - halfHit && y <= ty + halfHit
  );

  if (check(l, t)) return 'nw';
  if (check(cX, t)) return 'n';
  if (check(r, t)) return 'ne';
  if (check(r, cY)) return 'e';
  if (check(r, b)) return 'se';
  if (check(cX, b)) return 's';
  if (check(l, b)) return 'sw';
  if (check(l, cY)) return 'w';
  if (x > l && x < r && y > t && y < b) return 'move';

  return null;
}

function getDist(touches) {
  return Math.hypot(
    touches[0].clientX - touches[1].clientX,
    touches[0].clientY - touches[1].clientY
  );
}

function getCanvasPointFromClient(clientX, clientY, canvas, viewScale = 1, viewX = 0, viewY = 0) {
  const rect = canvas.getBoundingClientRect();
  const computedStyle = window.getComputedStyle(canvas);
  const baseWidth = parseFloat(computedStyle.width) || (rect.width / viewScale) || canvas.width;
  const baseHeight = parseFloat(computedStyle.height) || (rect.height / viewScale) || canvas.height;
  const baseLeft = rect.left - viewX;
  const baseTop = rect.top - viewY;
  const localX = (clientX - baseLeft - viewX) / viewScale;
  const localY = (clientY - baseTop - viewY) / viewScale;
  const scaleX = canvas.width / baseWidth;
  const scaleY = canvas.height / baseHeight;

  return {
    x: localX * scaleX,
    y: localY * scaleY
  };
}

function getPos(clientX, clientY, canvas, viewScale = 1, viewX = 0, viewY = 0) {
  return getCanvasPointFromClient(clientX, clientY, canvas, viewScale, viewX, viewY);
}

function constrainStampTextPosition(ctx, stamp, canvasWidth, canvasHeight, padding) {
  if (!stamp) return 'left';

  const textAlign = getStampTextAlign(stamp);
  if (!canvasWidth) return textAlign;

  const metrics = getResponsiveStampMetrics(stamp, canvasWidth, canvasHeight);
  const effectiveMargin = typeof padding === 'number' ? padding : metrics.margin;
  const edgePadding = effectiveMargin + metrics.boxPadding;

  const bbox = getTextBoundingBox(ctx, stamp);
  if (!bbox) {
    stamp.x = clampValue(stamp.x, edgePadding, canvasWidth - edgePadding);
    if (canvasHeight) {
      stamp.y = clampValue(stamp.y, edgePadding, canvasHeight - edgePadding);
    }
    return textAlign;
  }

  // Constrain horizontal position (X axis)
  const availableWidth = Math.max(0, canvasWidth - (edgePadding * 2));
  if (bbox.w >= availableWidth) {
    if (textAlign === 'right') {
      stamp.x = canvasWidth - edgePadding;
    } else if (textAlign === 'center') {
      stamp.x = canvasWidth / 2;
    } else {
      stamp.x = edgePadding;
    }
  } else {
    if (textAlign === 'right') {
      stamp.x = clampValue(stamp.x, edgePadding + bbox.w, canvasWidth - edgePadding);
    } else if (textAlign === 'center') {
      const halfWidth = bbox.w / 2;
      stamp.x = clampValue(stamp.x, edgePadding + halfWidth, canvasWidth - edgePadding - halfWidth);
    } else {
      stamp.x = clampValue(stamp.x, edgePadding, canvasWidth - edgePadding - bbox.w);
    }
  }

  // Constrain vertical position (Y axis) if canvasHeight is provided
  if (canvasHeight) {
    const availableHeight = Math.max(0, canvasHeight - (edgePadding * 2));
    const minY = edgePadding + metrics.fontSize;
    const maxY = canvasHeight - edgePadding - bbox.h + metrics.fontSize;
    stamp.y = bbox.h >= availableHeight ? minY : clampValue(stamp.y, minY, maxY);
  }

  return textAlign;
}

function drawCropUI(ctx, canvas, cropRect, viewScale) {
  if (!cropRect) return;

  ctx.save();
  ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
  ctx.beginPath();
  ctx.rect(0, 0, canvas.width, canvas.height);
  ctx.rect(cropRect.x, cropRect.y, cropRect.w, cropRect.h);
  ctx.clip('evenodd');
  ctx.fill();

  ctx.strokeStyle = 'rgba(0,0,0,0.5)';
  ctx.lineWidth = 4 / viewScale;
  ctx.setLineDash([]);
  ctx.strokeRect(cropRect.x, cropRect.y, cropRect.w, cropRect.h);

  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2 / viewScale;
  ctx.setLineDash([12, 6]);
  ctx.strokeRect(cropRect.x, cropRect.y, cropRect.w, cropRect.h);

  ctx.setLineDash([]);
  const vHandle = VISUAL_HANDLE_SIZE / viewScale;
  const halfH = vHandle / 2;

  ctx.fillStyle = '#3b82f6';
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2 / viewScale;

  const drawH = (cx, cy) => {
    ctx.beginPath();
    ctx.rect(cx - halfH, cy - halfH, vHandle, vHandle);
    ctx.fill();
    ctx.stroke();
  };

  const l = cropRect.x;
  const cX = cropRect.x + cropRect.w / 2;
  const r = cropRect.x + cropRect.w;
  const t = cropRect.y;
  const cY = cropRect.y + cropRect.h / 2;
  const b = cropRect.y + cropRect.h;

  drawH(l, t);
  drawH(cX, t);
  drawH(r, t);
  drawH(r, cY);
  drawH(r, b);
  drawH(cX, b);
  drawH(l, b);
  drawH(l, cY);

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
  ctx.lineWidth = 1 / viewScale;
  ctx.beginPath();
  ctx.moveTo(cropRect.x + cropRect.w / 3, cropRect.y);
  ctx.lineTo(cropRect.x + cropRect.w / 3, cropRect.y + cropRect.h);
  ctx.moveTo(cropRect.x + 2 * cropRect.w / 3, cropRect.y);
  ctx.lineTo(cropRect.x + 2 * cropRect.w / 3, cropRect.y + cropRect.h);
  ctx.moveTo(cropRect.x, cropRect.y + cropRect.h / 3);
  ctx.lineTo(cropRect.x + cropRect.w, cropRect.y + cropRect.h / 3);
  ctx.moveTo(cropRect.x, cropRect.y + 2 * cropRect.h / 3);
  ctx.lineTo(cropRect.x + cropRect.w, cropRect.y + 2 * cropRect.h / 3);
  ctx.stroke();

  ctx.restore();
}

function setupHighResCanvas(canvas, ctx, sourceImage, isUsingCanvasSource, maxDimension) {
  if (!sourceImage) return;

  let w = getSourceWidth(sourceImage, isUsingCanvasSource);
  let h = getSourceHeight(sourceImage, isUsingCanvasSource);

  if (w > maxDimension || h > maxDimension) {
    const ratio = w / h;
    if (w > h) {
      w = maxDimension;
      h = Math.round(w / ratio);
    } else {
      h = maxDimension;
      w = Math.round(h * ratio);
    }
  }

  canvas.width = w;
  canvas.height = h;

  const padding = 20;
  const isMobile = window.innerWidth < 768;
  const screenW = isMobile ? (window.innerWidth - padding) : (window.innerWidth - 380);
  const screenH = isMobile ? (window.innerHeight * 0.40) : (window.innerHeight - 80);
  const ratio = w / h;

  let cssW = screenW;
  let cssH = cssW / ratio;

  if (cssH > screenH) {
    cssH = screenH;
    cssW = cssH * ratio;
  }

  canvas.style.width = `${cssW}px`;
  canvas.style.height = `${cssH}px`;
  ctx.imageSmoothingQuality = 'high';

  return { w, h };
}

function applyCrop(sourceImage, isUsingCanvasSource, cropRect) {
  if (!sourceImage || !cropRect) return null;

  const x = cropRect.w < 0 ? cropRect.x + cropRect.w : cropRect.x;
  const y = cropRect.h < 0 ? cropRect.y + cropRect.h : cropRect.y;
  const w = Math.abs(cropRect.w);
  const h = Math.abs(cropRect.h);

  const tC = document.createElement('canvas');
  tC.width = w;
  tC.height = h;

  const tX = tC.getContext('2d');
  tX.drawImage(sourceImage, x, y, w, h, 0, 0, w, h);

  return tC;
}

// [ADDED]
function getDefaultFrameTransform() {
  return {
    scale: 1,
    offsetX: 0,
    offsetY: 0
  };
}

// [ADDED]
function normalizeFrameTransform(transform) {
  return {
    scale: Math.max(1, Number(transform && transform.scale) || 1),
    offsetX: Number(transform && transform.offsetX) || 0,
    offsetY: Number(transform && transform.offsetY) || 0
  };
}

// [ADDED]
function getImageCoverMetrics(image, dx, dy, dw, dh, transform = {}) {
  const sw = image.width || image.naturalWidth;
  const sh = image.height || image.naturalHeight;
  const frameTransform = normalizeFrameTransform(transform);
  const scale = Math.max(dw / sw, dh / sh) * frameTransform.scale;
  const drawW = sw * scale;
  const drawH = sh * scale;
  const offsetX = dx + (dw - drawW) / 2 + frameTransform.offsetX;
  const offsetY = dy + (dh - drawH) / 2 + frameTransform.offsetY;

  return { sw, sh, scale, drawW, drawH, offsetX, offsetY };
}

// [ADDED]
function clampFrameTransformToSlot(image, slotRect, transform = {}) {
  const nextTransform = normalizeFrameTransform(transform);
  if (!image || !slotRect) return nextTransform;

  const metrics = getImageCoverMetrics(
    image,
    slotRect.x,
    slotRect.y,
    slotRect.w,
    slotRect.h,
    nextTransform
  );
  const maxOffsetX = Math.max(0, (metrics.drawW - slotRect.w) / 2);
  const maxOffsetY = Math.max(0, (metrics.drawH - slotRect.h) / 2);

  nextTransform.offsetX = clampValue(nextTransform.offsetX, -maxOffsetX, maxOffsetX);
  nextTransform.offsetY = clampValue(nextTransform.offsetY, -maxOffsetY, maxOffsetY);

  return nextTransform;
}

// [UPDATED] Existing cover draw now accepts per-frame scale and pan.
function drawImageCover(ctx, image, dx, dy, dw, dh, transform = {}) {
  const metrics = getImageCoverMetrics(image, dx, dy, dw, dh, transform);

  ctx.drawImage(image, metrics.offsetX, metrics.offsetY, metrics.drawW, metrics.drawH);
}

function buildRoundedRectPath(ctx, x, y, width, height, radius) {
  const safeRadius = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + safeRadius, y);
  ctx.lineTo(x + width - safeRadius, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + safeRadius);
  ctx.lineTo(x + width, y + height - safeRadius);
  ctx.quadraticCurveTo(x + width, y + height, x + width - safeRadius, y + height);
  ctx.lineTo(x + safeRadius, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - safeRadius);
  ctx.lineTo(x, y + safeRadius);
  ctx.quadraticCurveTo(x, y, x + safeRadius, y);
  ctx.closePath();
}

// [UPDATED] Layout selection now comes from the config object.
function getCollageLayout(count, layoutKey = 'auto') {
  const presetGroup = COLLAGE_LAYOUT_PRESETS[count];
  if (layoutKey !== 'auto' && presetGroup && presetGroup[layoutKey]) {
    return presetGroup[layoutKey];
  }

  if (layoutKey !== 'auto' && layouts[layoutKey]) {
    return layouts[layoutKey];
  }

  return layouts[`grid${count}`] || layouts.grid1;
}

// [UPDATED]
function getCollageFrameCapacity(layoutKey = 'auto') {
  return COLLAGE_LIMIT;
}

// [ADDED]
function getCollageSlotRect(slot, canvasWidth, canvasHeight, gap) {
  const slotX = Math.round(slot.x * canvasWidth);
  const slotY = Math.round(slot.y * canvasHeight);
  const slotW = Math.round(slot.w * canvasWidth);
  const slotH = Math.round(slot.h * canvasHeight);

  return {
    x: slotX + gap,
    y: slotY + gap,
    w: Math.max(1, slotW - (gap * 2)),
    h: Math.max(1, slotH - (gap * 2))
  };
}

// [ADDED]
function getCollageFrameAtPoint(pointX, pointY, canvasWidth, canvasHeight, imageCount, layoutKey = 'auto') {
  const layout = getCollageLayout(imageCount, layoutKey);
  const gap = imageCount > 1 ? Math.max(8, Math.round(Math.min(canvasWidth, canvasHeight) * 0.008)) : 0;

  for (let index = 0; index < Math.min(imageCount, layout.length); index++) {
    const rect = getCollageSlotRect(layout[index], canvasWidth, canvasHeight, gap);
    if (
      pointX >= rect.x &&
      pointX <= rect.x + rect.w &&
      pointY >= rect.y &&
      pointY <= rect.y + rect.h
    ) {
      return { index, rect };
    }
  }

  return null;
}

// [UPDATED] Compose accepts layout and per-frame transforms.
function composeCollageCanvas(images, maxDimension = COLLAGE_MAX_DIMENSION, layoutKey = 'auto', frameTransforms = []) {
  if (!images || !images.length) return null;

  const canvas = document.createElement('canvas');
  canvas.width = maxDimension;
  canvas.height = maxDimension;

  const ctx = canvas.getContext('2d');
  // [UPDATED]
  let layout;
  const requestedLayoutKey = layoutKey || (typeof selectedLayoutKey !== 'undefined' ? selectedLayoutKey : 'auto');

  if (requestedLayoutKey !== 'auto') {
    const presetGroup = COLLAGE_LAYOUT_PRESETS[images.length];
    layout = presetGroup ? presetGroup[requestedLayoutKey] : null;
  }

  if (!layout) {
    layout = getCollageLayout(images.length);
  }

  const gap = images.length > 1 ? Math.max(8, Math.round(maxDimension * 0.008)) : 0;

  ctx.fillStyle = '#020617';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  layout.forEach((slot, index) => {
    const img = images[index];
    if (!img) return;

    const slotRect = getCollageSlotRect(slot, canvas.width, canvas.height, gap);
    const frameTransform = clampFrameTransformToSlot(img, slotRect, frameTransforms[index]);

    ctx.save();
    buildRoundedRectPath(ctx, slotRect.x, slotRect.y, slotRect.w, slotRect.h, Math.max(18, gap));
    ctx.clip();
    drawImageCover(ctx, img, slotRect.x, slotRect.y, slotRect.w, slotRect.h, frameTransform);
    ctx.restore();
  });

  return canvas;
}
