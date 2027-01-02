import { ImagePlus, X } from 'lucide-react'
import { Card } from './ui'

/** Pick screenshots (up to the limit) and show small previews with remove buttons. */
export default function SubmitUploadCard({ input, files, pick, removeFile, maxFiles, maxMb }) {
  return (
    <Card>
        <button
          type="button"
          onClick={() => input.current?.click()}
          className="flex w-full flex-col items-center gap-2 rounded-xl border-2 border-dashed border-ink-600 py-10 text-slate-300 transition hover:border-accent hover:bg-accent/5"
        >
          <ImagePlus size={32} className="text-accent" />
          <span className="font-semibold text-white">Tap to choose screenshots</span>
          <span className="text-xs text-slate-500">Up to {maxFiles} images · {maxMb} MB each</span>
        </button>
        <input ref={input} type="file" accept="image/*" multiple className="hidden" onChange={pick} />

        {files.length > 0 && (
          <div className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-4">
            {files.map((f) => (
              <div key={f.key} className="group relative aspect-square overflow-hidden rounded-lg border border-ink-600">
                <img src={f.preview} alt="" className="h-full w-full object-cover" />
                <button type="button" onClick={() => removeFile(f)}
                  className="absolute right-1 top-1 rounded-full bg-black/70 p-1 text-white"><X size={12} /></button>
              </div>
            ))}
          </div>
        )}

    </Card>
  )
}
