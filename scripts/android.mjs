import { execFileSync } from 'node:child_process'
import { createHash, randomBytes } from 'node:crypto'
import { existsSync } from 'node:fs'
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'

const windows = process.platform === 'win32'
const sdk =
  process.env.ANDROID_HOME ||
  process.env.ANDROID_SDK_ROOT ||
  (windows ? join(process.env.LOCALAPPDATA, 'Android/Sdk') : join(homedir(), 'Android/Sdk'))
if (!existsSync(join(sdk, 'platforms/android-36/android.jar'))) {
  throw new Error('请将 ANDROID_HOME 指向已安装 Android SDK Platform 36 的目录')
}

// Create a local signing identity once. Never silently replace a missing half of a key pair.
const dir = join(homedir(), '.android/nightrush')
const key = join(dir, 'release.p12')
const secret = join(dir, 'password.txt')
if (existsSync(key) !== existsSync(secret)) throw new Error('签名资料不完整，请从备份恢复 ' + dir)
if (!existsSync(key)) {
  await mkdir(dir, { recursive: true, mode: 0o700 })
  const password = randomBytes(32).toString('hex')
  const keytool = process.env.JAVA_HOME ? join(process.env.JAVA_HOME, 'bin/keytool') : 'keytool'
  execFileSync(
    keytool,
    [
      '-genkeypair',
      '-keystore',
      key,
      '-storetype',
      'PKCS12',
      '-alias',
      'nightrush',
      '-storepass:env',
      'NR_KEY_PASSWORD',
      '-keyalg',
      'RSA',
      '-keysize',
      '3072',
      '-validity',
      '10950',
      '-dname',
      'CN=NightRush',
    ],
    { stdio: 'inherit', env: { ...process.env, NR_KEY_PASSWORD: password } }
  )
  await writeFile(secret, password, { flag: 'wx', mode: 0o600 })
  console.log('请妥善备份本机签名资料，后续覆盖安装需要沿用此密钥。', dir)
}

execFileSync(windows ? 'gradlew.bat' : 'sh', windows ? ['assembleRelease'] : ['gradlew', 'assembleRelease'], {
  cwd: 'android',
  shell: windows,
  stdio: 'inherit',
  env: { ...process.env, ANDROID_HOME: sdk },
})
const outputs = 'android/build/outputs/apk/release'
const metadata = JSON.parse(await readFile(join(outputs, 'output-metadata.json'), 'utf8'))
const [{ outputFile, versionName }] = metadata.elements
const name = 'NightRush-' + versionName + '-android.apk'
const directory = process.env.NIGHTRUSH_EDITION === 'online' ? 'release/online' : 'release/android'
const target = join(directory, name)
await mkdir(directory, { recursive: true })
await copyFile(join(outputs, outputFile), target)
const digest = createHash('sha256')
  .update(await readFile(target))
  .digest('hex')
await writeFile(target + '.sha256', digest + '  ' + name + '\n')
console.log(target, digest)
