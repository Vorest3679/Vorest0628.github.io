const jwt = require('jsonwebtoken')
const { ApiError } = require('./error')

const MIN_SECRET_BYTES = 32

let hasWarnedAboutWeakSecret = false

const getConfiguredJwtSecret = () => {
  return typeof process.env.JWT_SECRET === 'string' ? process.env.JWT_SECRET.trim() : ''
}

const resolveJwtSecret = () => {
  const configuredSecret = getConfiguredJwtSecret()
  if (!configuredSecret) {
    // 不再使用任何代码内硬编码的回退密钥，未配置时直接失败
    throw new ApiError(503, '服务端缺少 JWT_SECRET 配置，请联系管理员。')
  }

  if (Buffer.byteLength(configuredSecret, 'utf8') < MIN_SECRET_BYTES) {
    if (process.env.NODE_ENV === 'production' || process.env.VERCEL === '1') {
      throw new ApiError(503, `JWT_SECRET 强度不足（至少 ${MIN_SECRET_BYTES} 字节），请使用 openssl rand -base64 48 生成并配置。`)
    }

    if (!hasWarnedAboutWeakSecret) {
      console.warn(`⚠️ JWT_SECRET 长度不足 ${MIN_SECRET_BYTES} 字节，存在被离线爆破的风险，请尽快更换为强随机密钥。`)
      hasWarnedAboutWeakSecret = true
    }
  }

  return configuredSecret
}

const signToken = (payload, options = {}) => {
  return jwt.sign(payload, resolveJwtSecret(), { algorithm: 'HS256', ...options })
}

const verifyToken = (token, options = {}) => {
  return jwt.verify(token, resolveJwtSecret(), { algorithms: ['HS256'], ...options })
}

module.exports = {
  getConfiguredJwtSecret,
  resolveJwtSecret,
  signToken,
  verifyToken
}
