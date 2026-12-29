import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const plugin = require('../plugins/withAndroidKeyboardFocus') as ((config: unknown) => unknown) & {
  patchMainApplication: (contents: string) => string;
};

const { patchMainApplication } = plugin;

const REQUIRED_IMPORTS = [
  'import com.facebook.react.internal.featureflags.ReactNativeFeatureFlags',
  'import com.facebook.react.internal.featureflags.ReactNativeFeatureFlagsOverrides_RNOSS_Stable_Android',
  'import com.facebook.react.internal.featureflags.ReactNativeFeatureFlagsProvider',
];

const SDK_57_MAIN_APP = `package com.sngugi.thread

import android.app.Application
import com.facebook.react.ReactApplication
import com.facebook.react.ReactNativeApplicationEntryPoint.loadReactNative
import expo.modules.ApplicationLifecycleDispatcher

class MainApplication : Application(), ReactApplication {
  override fun onCreate() {
    super.onCreate()
    loadReactNative(this)
    ApplicationLifecycleDispatcher.onApplicationCreate(this)
  }
}
`;

const LEGACY_MAIN_APP = `package com.sngugi.thread

import android.app.Application
import com.facebook.react.ReactApplication
import com.facebook.react.defaults.DefaultNewArchitectureEntryPoint
import expo.modules.ApplicationLifecycleDispatcher

class MainApplication : Application(), ReactApplication {
  override fun onCreate() {
    super.onCreate()
    if (BuildConfig.IS_NEW_ARCHITECTURE_ENABLED) {
      DefaultNewArchitectureEntryPoint.load()
    }
    ApplicationLifecycleDispatcher.onApplicationCreate(this)
  }
}
`;

describe('withAndroidKeyboardFocus config plugin (#152)', () => {
  it('exports a plugin function alongside patchMainApplication', () => {
    expect(typeof plugin).toBe('function');
    expect(typeof patchMainApplication).toBe('function');
  });

  it('patches Expo SDK 57 MainApplication.kt immediately after loadReactNative(this)', () => {
    const out = patchMainApplication(SDK_57_MAIN_APP);

    for (const imp of REQUIRED_IMPORTS) {
      expect(out).toContain(imp);
    }

    const anchorIdx = out.indexOf('    loadReactNative(this)');
    const overrideIdx = out.indexOf('    // native-keyboard-focus (#152): let hardware Tab leave ReactScrollView.');
    const lifecycleIdx = out.indexOf('    ApplicationLifecycleDispatcher.onApplicationCreate(this)');

    expect(anchorIdx).toBeGreaterThan(-1);
    expect(overrideIdx).toBeGreaterThan(anchorIdx);
    expect(lifecycleIdx).toBeGreaterThan(overrideIdx);
    expect(out).toContain('ReactNativeFeatureFlags.dangerouslyForceOverride(');
    expect(out).toContain(
      'object : ReactNativeFeatureFlagsProvider by ReactNativeFeatureFlagsOverrides_RNOSS_Stable_Android() {'
    );
    expect(out).toContain('override fun enableCustomFocusSearchOnClippedElementsAndroid(): Boolean = false');
  });

  it('patches legacy MainApplication.kt immediately after DefaultNewArchitectureEntryPoint.load()', () => {
    const out = patchMainApplication(LEGACY_MAIN_APP);

    for (const imp of REQUIRED_IMPORTS) {
      expect(out).toContain(imp);
    }

    const anchorIdx = out.indexOf('      DefaultNewArchitectureEntryPoint.load()');
    const overrideIdx = out.indexOf('      // native-keyboard-focus (#152): let hardware Tab leave ReactScrollView.');
    const closingBraceIdx = out.indexOf('    }', overrideIdx);

    expect(anchorIdx).toBeGreaterThan(-1);
    expect(overrideIdx).toBeGreaterThan(anchorIdx);
    expect(closingBraceIdx).toBeGreaterThan(overrideIdx);
  });

  it('is idempotent across repeated runs on both anchors', () => {
    for (const sample of [SDK_57_MAIN_APP, LEGACY_MAIN_APP]) {
      const once = patchMainApplication(sample);
      const twice = patchMainApplication(once);
      expect(twice).toBe(once);
      expect(twice.split('// native-keyboard-focus (#152)').length - 1).toBe(1);
      const lines = twice.split(/\r?\n/);
      for (const imp of REQUIRED_IMPORTS) {
        expect(lines.filter((line) => line === imp).length).toBe(1);
      }
    }
  });

  it('throws loudly when neither anchor line is present', () => {
    const broken = `package com.sngugi.thread

import android.app.Application

class MainApplication : Application() {
  override fun onCreate() {
    super.onCreate()
    // loadReactNative(this)
  }
}
`;

    expect(() => patchMainApplication(broken)).toThrow(/loadReactNative\(this\)/);
  });

  it('ignores import-like lines inside comments/strings below the class declaration and preserves CRLF', () => {
    const crlfWithComment = [
      'package com.sngugi.thread',
      '',
      'import android.app.Application',
      '',
      'class MainApplication : Application() {',
      '  /* example:',
      'import com.facebook.react.internal.featureflags.ReactNativeFeatureFlags',
      '  */',
      '  override fun onCreate() {',
      '    super.onCreate()',
      '    loadReactNative(this)',
      '  }',
      '}',
      '',
    ].join('\r\n');

    const out = patchMainApplication(crlfWithComment);
    expect(out).toContain('\r\n');
    expect(out).not.toMatch(/[^\r]\n/);
    const classIdx = out.indexOf('class MainApplication');
    for (const imp of REQUIRED_IMPORTS) {
      const impIdx = out.indexOf(imp);
      expect(impIdx).toBeGreaterThan(-1);
      expect(impIdx).toBeLessThan(classIdx);
    }
  });

  it('registers ./plugins/withAndroidKeyboardFocus in app.json expo.plugins', () => {
    const app = JSON.parse(readFileSync(join(__dirname, '..', 'app.json'), 'utf8')) as {
      expo: { plugins: unknown[] };
    };

    expect(app.expo.plugins).toContain('./plugins/withAndroidKeyboardFocus');
  });
});
