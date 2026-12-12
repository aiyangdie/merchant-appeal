import { jest } from '@jest/globals'
import mysql from 'mysql2/promise'
import { initDatabase } from '../../server/db.js'

const fields = ['avg_professionalism', 'avg_appeal_success', 'product_recommendation_count']

// Stop before later initialization / seeding. No connection or background timer.
async function initialize(existing, fail = false) {
  const stop = new Error('end of metrics initialization')
  let cols = existing && new Set(existing)
  async function execute(sql) {
    if (sql.includes('CREATE TABLE IF NOT EXISTS conversation_tags')) throw stop
    if (sql.includes('CREATE TABLE IF NOT EXISTS learning_metrics') && !cols) {
      cols = new Set(fields.filter(field => sql.includes(field + ' ')))
    }
    const m = sql.match(/ALTER TABLE learning_metrics ADD COLUMN (\w+)/)
    if (m) {
      if (!cols) throw new Error('table missing')
      if (cols.has(m[1])) throw Object.assign(new Error('duplicate'), { code: 'ER_DUP_FIELDNAME' })
      if (fail) throw new Error('alter denied')
      cols.add(m[1])
    }
    return [[], []]
  }
  jest.spyOn(global, 'setInterval').mockImplementation(() => 0)
  jest.spyOn(mysql, 'createConnection').mockResolvedValue({ execute, end: async () => {} })
  jest.spyOn(mysql, 'createPool').mockReturnValue({ execute, pool: { on() {} } })
  try {
    await initDatabase()
    throw new Error('missing stop marker')
  } catch (error) {
    if (error !== stop) throw error
    return cols
  } finally {
    jest.restoreAllMocks()
  }
}

test('首次建库即可写入全部学习指标', async () => {
  expect(await initialize(null)).toEqual(new Set(fields))
})
test('兼容部分迁移和再次启动', async () => {
  expect(await initialize([fields[0]])).toEqual(new Set(fields))
  expect(await initialize(fields)).toEqual(new Set(fields))
})
test('不能吞掉真实迁移错误', async () => {
  await expect(initialize([], true)).rejects.toThrow('alter denied')
})
