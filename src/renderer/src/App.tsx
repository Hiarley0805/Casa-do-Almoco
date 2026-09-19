function App(): React.JSX.Element {
  const ipcHandle = (): void => {
    window.electron.ipcRenderer.send('ping')
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-zinc-900 text-white">
      <h1 className="mb-4 text-4xl font-bold">
        Electron + React + Tailwind
      </h1>

      <p className="mb-6 text-zinc-400">
        Tailwind está funcionando!
      </p>

      <button
        onClick={ipcHandle}
        className="rounded-lg bg-blue-600 px-5 py-2.5 font-medium hover:bg-blue-700"
      >
        Enviar IPC
      </button>
    </main>
  )
}

export default App
