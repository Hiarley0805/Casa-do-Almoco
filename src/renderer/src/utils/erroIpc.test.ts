import { expect, it, vi } from 'vitest'
import { comPrazoDeLeitura, PrazoDeLeituraIpc } from './erroIpc'

it('libera a leitura que não responde e remove o timer ao concluir uma leitura normal', async () => {
  vi.useFakeTimers()
  try {
    const pendente = comPrazoDeLeitura(() => new Promise(() => {}), 20)
    const expirou = expect(pendente).rejects.toBeInstanceOf(PrazoDeLeituraIpc)
    await vi.advanceTimersByTimeAsync(20)
    await expirou

    await expect(comPrazoDeLeitura(async () => 'pronto')).resolves.toBe('pronto')
    expect(vi.getTimerCount()).toBe(0)
  } finally {
    vi.useRealTimers()
  }
})
