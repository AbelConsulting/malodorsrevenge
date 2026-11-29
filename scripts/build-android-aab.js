const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const signingVariables = [
  'ANDROID_UPLOAD_KEYSTORE',
  'ANDROID_UPLOAD_STORE_PASSWORD',
  'ANDROID_UPLOAD_KEY_ALIAS',
  'ANDROID_UPLOAD_KEY_PASSWORD'
];
const missing = signingVariables.filter((name) => !process.env[name]);

if (missing.length) {
  throw new Error(`Missing upload signing configuration: ${missing.join(', ')}`);
}

const keystorePath = process.env.ANDROID_UPLOAD_KEYSTORE;
if (!path.isAbsolute(keystorePath)) {
  throw new Error('ANDROID_UPLOAD_KEYSTORE must be an absolute path outside the repository.');
}
if (!fs.existsSync(keystorePath)) {
  throw new Error('The configured upload keystore file does not exist.');
}

const androidDir = path.resolve(__dirname, '..', 'android');
const gradleWrapper = process.platform === 'win32' ? 'gradlew.bat' : './gradlew';
const result = spawnSync(gradleWrapper, ['bundleRelease'], {
  cwd: androidDir,
  env: process.env,
  shell: process.platform === 'win32',
  stdio: 'inherit'
});

if (result.error) throw result.error;
if (result.status !== 0) process.exitCode = result.status || 1;
