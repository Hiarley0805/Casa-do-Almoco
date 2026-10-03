import { ipcMain } from 'electron'
import { ControladorDeItem } from '../controllers/ControladorDeItem'
import { NovoItem } from '../models/Item'

export function registrarRotasDeItem(): void {
  const controlador = new ControladorDeItem()

  ipcMain.handle('item:listar', () => controlador.listar())
  ipcMain.handle('item:cadastrar', (_e, dados: NovoItem) => controlador.cadastrar(dados))
  ipcMain.handle('item:atualizarQuantidade', (_e, id: number, qtd: number) =>
    controlador.atualizarQuantidade(id, qtd)
  )
}