const User = require('../models/User')
const { ApiError } = require('../utils/error')
const { verifyToken } = require('../utils/jwt')

/*
auth.js函数一览：
auth 验证JWT令牌
optionalAuth 可选认证中间件
checkRole 检查用户角色
*/

/**
 * 校验 JWT 并回查数据库实时状态：
 * - 用户必须存在且未被禁用
 * - 角色以数据库实时值为准，不信任历史 token 中的 role
 * - 若密码已修改（passwordChangedAt 晚于 token 签发时间），旧 token 失效
 */
const resolveUserFromToken = async (token) => {
  const decoded = verifyToken(token)
  if (!decoded || !decoded.id) {
    throw new ApiError(401, '无效的令牌')
  }

  const user = await User.findById(decoded.id).select('username role isActive passwordChangedAt')
  if (!user) {
    throw new ApiError(401, '账户不存在，请重新登录')
  }

  if (!user.isActive) {
    throw new ApiError(401, '账户已被禁用')
  }

  if (user.passwordChangedAt && decoded.iat) {
    const changedAtMs = user.passwordChangedAt.getTime()
    // JWT iat 精度为秒，预留 1 秒时钟/取整容差，避免刚改密后签发的 token 被误拒
    if (decoded.iat * 1000 < changedAtMs - 1000) {
      throw new ApiError(401, '登录状态已失效，请重新登录')
    }
  }

  return {
    id: String(user._id),
    username: user.username,
    role: user.role
  }
}

// 验证JWT令牌
exports.auth = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new ApiError(401, '请先登录')
    }

    const token = authHeader.split(' ')[1]
    req.user = await resolveUserFromToken(token)
    next()
  } catch (error) {
    if (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError') {
      next(new ApiError(401, error.name === 'TokenExpiredError' ? '令牌已过期' : '无效的令牌'))
    } else if (error.name === 'CastError') {
      next(new ApiError(401, '无效的令牌'))
    } else {
      next(error)
    }
  }
}

// 可选认证中间件：如果提供了有效的令牌，则附加用户信息
exports.optionalAuth = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.split(' ')[1]
      req.user = await resolveUserFromToken(token)
    }
    next()
  } catch (error) {
    // 令牌无效、过期或账户已禁用/改密时，按未登录访客处理
    next()
  }
}

// 检查用户角色
exports.checkRole = (...roles) => {
  return (req, res, next) => {
    // 确保 req.user 存在后再检查 role
    if (!req.user || !roles.includes(req.user.role)) {
      return next(new ApiError(403, '没有权限执行此操作'))
    }
    next()
  }
}
