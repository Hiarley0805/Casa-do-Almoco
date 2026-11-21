export default function AvisoFalhaLeitura({
  mensagem,
  onTentarNovamente
}: {
  mensagem: string
  onTentarNovamente: () => void
}): React.JSX.Element {
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-md bg-red-50 px-4 py-2 text-sm text-red-800">
      <p role="alert">{mensagem}</p>
      <button type="button" onClick={onTentarNovamente} className="font-semibold underline">
        Tentar novamente
      </button>
    </div>
  )
}
