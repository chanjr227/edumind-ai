import { useEffect, useRef, useState } from "react";
import { sanitizeLessonHtml } from "../utils/sanitizeLessonHtml";

interface RichLessonEditorProps {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
}

function RichLessonEditor({
  value,
  onChange,
  disabled = false,
}: RichLessonEditorProps) {
  const editorRef = useRef<HTMLDivElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const editor = editorRef.current;
    if (!editor || editor === document.activeElement) return;

    const safeHtml = sanitizeLessonHtml(value);
    if (editor.innerHTML !== safeHtml) {
      editor.innerHTML = safeHtml;
    }
  }, [value]);

  const syncEditorValue = () => {
    if (editorRef.current) {
      onChange(editorRef.current.innerHTML);
    }
  };

  const runCommand = (command: string, value?: string) => {
    if (!editorRef.current || disabled) return;

    editorRef.current.focus();
    document.execCommand(command, false, value);
    syncEditorValue();
  };

  const insertHtml = (html: string) => {
    if (!editorRef.current || disabled) return;

    editorRef.current.focus();
    document.execCommand("insertHTML", false, html);
    syncEditorValue();
  };

  const handleImageSelected = (file?: File) => {
    if (!file) return;
    setError("");

    if (!["image/png", "image/jpeg", "image/gif", "image/webp"].includes(file.type)) {
      setError("Gunakan gambar PNG, JPG, GIF, atau WebP.");
      return;
    }

    if (file.size > 2 * 1024 * 1024) {
      setError("Ukuran gambar maksimal 2 MB.");
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== "string") {
        setError("Gambar tidak dapat dibaca.");
        return;
      }

      const image = document.createElement("img");
      image.src = reader.result;
      image.alt = file.name.replace(/\.[^.]+$/, "").slice(0, 100);
      insertHtml(image.outerHTML);
    };
    reader.onerror = () => setError("Gagal membaca file gambar.");
    reader.readAsDataURL(file);
  };

  return (
    <div className="rich-lesson-editor">
      <div className="rich-lesson-toolbar" role="toolbar" aria-label="Format lesson">
        <button
          type="button"
          title="Tebal"
          aria-label="Tebal"
          disabled={disabled}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => runCommand("bold")}
        >
          B
        </button>
        <button
          type="button"
          title="Miring"
          aria-label="Miring"
          disabled={disabled}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => runCommand("italic")}
        >
          I
        </button>
        <button
          type="button"
          title="Judul bagian"
          aria-label="Judul bagian"
          disabled={disabled}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => runCommand("formatBlock", "h2")}
        >
          H2
        </button>
        <button
          type="button"
          title="Daftar berpoin"
          aria-label="Daftar berpoin"
          disabled={disabled}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => runCommand("insertUnorderedList")}
        >
          • List
        </button>
        <button
          type="button"
          title="Daftar bernomor"
          aria-label="Daftar bernomor"
          disabled={disabled}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => runCommand("insertOrderedList")}
        >
          1. List
        </button>
        <button
          type="button"
          title="Sisipkan tabel 2 × 2"
          aria-label="Sisipkan tabel 2 × 2"
          disabled={disabled}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() =>
            insertHtml(
              "<table><tbody><tr><th>Judul</th><th>Judul</th></tr><tr><td>Isi</td><td>Isi</td></tr></tbody></table><p><br></p>",
            )
          }
        >
          Tabel
        </button>
        <button
          type="button"
          title="Sisipkan blok kode"
          aria-label="Sisipkan blok kode"
          disabled={disabled}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() =>
            insertHtml("<pre><code>Tulis kode di sini</code></pre><p><br></p>")
          }
        >
          Kode
        </button>
        <button
          type="button"
          title="Sisipkan gambar"
          aria-label="Sisipkan gambar"
          disabled={disabled}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => imageInputRef.current?.click()}
        >
          Gambar
        </button>
      </div>

      <div
        ref={editorRef}
        className="rich-lesson-content-editor"
        contentEditable={!disabled}
        suppressContentEditableWarning
        role="textbox"
        aria-label="Isi artikel lesson"
        aria-multiline="true"
        onInput={syncEditorValue}
        onPaste={() => setError("")}
      />

      <input
        ref={imageInputRef}
        className="rich-lesson-image-input"
        type="file"
        accept="image/png,image/jpeg,image/gif,image/webp"
        onChange={(event) => {
          handleImageSelected(event.target.files?.[0]);
          event.target.value = "";
        }}
      />
      {error && <span className="rich-lesson-editor-error">{error}</span>}
      <small>
        Artikel lesson mendukung teks, gambar, tabel, dan blok kode. Gambar
        maksimal 2 MB.
      </small>
    </div>
  );
}

export default RichLessonEditor;
