const { ApiError } = require('../utils/error')

/**
 * 轻量级内存固定窗口限流中间件（不引入外部依赖）。
 * 说明：进程内存计数，单实例部署有效；多实例 / Serverless 环境下按实例独立计数。
 */
const createRateLimiter = ({ windowMs, max, message = '请求过于频繁，请稍后再试' }) => {
  const buckets = new Map()
  let lastCleanup = Date.now()

  const cleanup = (now) => {
    if (now - lastCleanup < windowMs) return
    for (const [key, bucket] of buckets) {
      if (now >= bucket.resetAt) buckets.delete(key)
    }
    lastCleanup = now
  }

  return (req, res, next) => {
    const now = Date.now()
    cleanup(now)

    const ip = req.ip || req.connection?.remoteAddress || 'unknown'
    const key = `${ip}:${req.baseUrl || ''}${req.path || ''}`
    let bucket = buckets.get(key)

    if (!bucket || now >= bucket.resetAt) {
      bucket = { count: 0, resetAt: now + windowMs }
      buckets.set(key, bucket)
    }

    bucket.count += 1
    res.setHeader('X-RateLimit-Limit', String(max))
    res.setHeader('X-RateLimit-Remaining', String(Math.max(0, max - bucket.count)))

    if (bucket.count > max) {
      const retryAfterSeconds = Math.ceil((bucket.resetAt - now) / 1000)
      res.setHeader('Retry-After', String(retryAfterSeconds))
      return next(new ApiError(429, message))
    }

    next()
  }
}

module.exports = { createRateLimiter }
