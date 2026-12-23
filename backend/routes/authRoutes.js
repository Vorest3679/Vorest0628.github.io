const express = require('express')
const router = express.Router()
const authController = require('../controllers/authController')
const { auth, checkRole } = require('../middleware/auth')
const { createRateLimiter } = require('../middleware/rateLimit')

const loginRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 20,
  message: '登录尝试过于频繁，请15分钟后再试'
})

const registerRateLimiter = createRateLimiter({
  windowMs: 60 * 60 * 1000,
  max: 10,
  message: '注册请求过于频繁，请稍后再试'
})

/**
 * 用户认证路由配置
 * 定义了用户注册、登录和身份验证相关的API端点
 * /api/auth/register 用户注册 post
 * /api/auth/login 用户登录 post
 * /api/auth/me 获取当前用户信息 get (需要认证)
 * /api/auth/ai-config 获取AI配置 get (需要认证，仅限管理员)
 * 功能：
 * - 新用户注册
 * - 用户登录认证
 * - 获取当前登录用户信息
 * - 管理员获取AI API配置
 */
// 注册新用户
router.post('/register', registerRateLimiter, authController.register)

// 用户登录
router.post('/login', loginRateLimiter, authController.login)

// 获取当前用户信息（需要认证）
router.get('/me', auth, authController.getCurrentUser)

// 获取 AI 配置（仅限管理员）
router.get('/ai-config', auth, checkRole('admin'), authController.getAiConfig)

module.exports = router 