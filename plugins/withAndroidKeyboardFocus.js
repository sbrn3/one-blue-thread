const { withMainApplication } = require('@expo/config-plugins');

const MARKER = '// native-keyboard-focus (#152)';

const REQUIRED_IMPORTS = [
  'import com.facebook.react.internal.featureflags.ReactNativeFeatureFlags',
  'import com.facebook.react.internal.featureflags.ReactNativeFeatureFlagsOverrides_RNOSS_Stable_Android',
  'import com.facebook.react.internal.featureflags.ReactNativeFeatureFlagsProvider',
];

const ANCHOR_PATTERN =
  /^([ \t]*)(?:loadReactNative\(this\)|DefaultNewArchitectureEntryPoint\.load\(\))[ \t]*(?=\r?$)/m;

const OVERRIDE_LINES = [
  `${MARKER}: let hardware Tab leave ReactScrollView.`,
  'ReactNativeFeatureFlags.dangerouslyForceOverride(',
  '  object : ReactNativeFeatureFlagsProvider by ReactNativeFeatureFlagsOverrides_RNOSS_Stable_Android() {',
  '    override fun enableCustomFocusSearchOnClippedElementsAndroid(): Boolean = false',
  '  }',
  ')',
];

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function addMissingImports(contents, eol) {
  const declMatch = /^(?:@\w+|(?:(?:open|abstract|sealed|data|internal|private|public|protected|override|final|const|lateinit)\s+)*(?:class|object|interface|fun|val|var)\b)/m.exec(
    contents
  );
  const header = declMatch ? contents.slice(0, declMatch.index) : contents;

  const missing = REQUIRED_IMPORTS.filter(
    (imp) => !new RegExp(`^${escapeRegExp(imp)}[ \\t]*\\r?$`, 'm').test(header)
  );
  if (missing.length === 0) return contents;

  const block = missing.join(eol);
  const importPattern = /^import [^\r\n]+$/gm;
  let lastImport = null;
  let match;
  while ((match = importPattern.exec(header)) !== null) {
    lastImport = match;
  }

  if (lastImport) {
    const insertAt = lastImport.index + lastImport[0].length;
    return `${contents.slice(0, insertAt)}${eol}${block}${contents.slice(insertAt)}`;
  }

  const packageMatch = /^package [^\r\n]+$/m.exec(header);
  if (packageMatch) {
    const insertAt = packageMatch.index + packageMatch[0].length;
    return `${contents.slice(0, insertAt)}${eol}${eol}${block}${contents.slice(insertAt)}`;
  }

  return `${block}${eol}${eol}${contents}`;
}

function patchMainApplication(contents) {
  const eol = contents.includes('\r\n') ? '\r\n' : '\n';
  const hasMarker = contents.includes(MARKER);
  const anchorMatch = hasMarker ? null : ANCHOR_PATTERN.exec(contents);

  if (!hasMarker && !anchorMatch) {
    throw new Error(
      'withAndroidKeyboardFocus: could not find loadReactNative(this) or DefaultNewArchitectureEntryPoint.load() in MainApplication.kt (#152).'
    );
  }

  let updated = addMissingImports(contents, eol);

  if (!hasMarker) {
    const updatedAnchor = ANCHOR_PATTERN.exec(updated);
    if (!updatedAnchor) {
      throw new Error(
        'withAndroidKeyboardFocus: anchor disappeared after adding imports in MainApplication.kt (#152).'
      );
    }
    const indent = updatedAnchor[1];
    const overrideBlock = OVERRIDE_LINES.map((line) => `${indent}${line}`).join(eol);
    const insertAt = updatedAnchor.index + updatedAnchor[0].length;
    updated = `${updated.slice(0, insertAt)}${eol}${overrideBlock}${updated.slice(insertAt)}`;
  }

  return updated;
}

function withAndroidKeyboardFocus(config) {
  return withMainApplication(config, (modConfig) => {
    if (modConfig.modResults.language !== 'kt') {
      throw new Error(
        `withAndroidKeyboardFocus: expected Kotlin MainApplication.kt, got ${modConfig.modResults.language} (#152).`
      );
    }
    modConfig.modResults.contents = patchMainApplication(modConfig.modResults.contents);
    return modConfig;
  });
}

module.exports = withAndroidKeyboardFocus;
module.exports.patchMainApplication = patchMainApplication;
