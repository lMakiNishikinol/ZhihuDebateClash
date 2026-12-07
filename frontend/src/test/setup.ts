import { configure } from '@testing-library/react'

/**
 * 全局测试环境设置。
 *
 * `findBy*` 默认等 1 秒；整套用例并行跑时，首个用例要等路由与页面模块初始化，
 * 实际渲染偶尔超过 1 秒，会以「找不到 h1」的形式偶发失败。这里统一放宽异步断言超时，
 * 断言内容和轮询逻辑不变，只是给慢机器和并行负载留余量。
 */
configure({ asyncUtilTimeout: 3000 })
