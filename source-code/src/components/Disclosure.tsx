import { useId, type ReactNode } from "react";
import { ChevronDown, Folder, FolderOpen } from "lucide-react";
export function Disclosure({
  title,
  open,
  onToggle,
  children,
}: {
  title: ReactNode;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <div className={`machine-disclosure ${open ? "is-open" : ""}`}>
      <button
        type="button"
        className="machine-folder-toggle"
        aria-expanded={open}
        aria-controls={id}
        onClick={onToggle}
      >
        {open ? <FolderOpen size={19} /> : <Folder size={19} />}
        <strong>{title}</strong>
        <ChevronDown size={18} className="folder-chevron" />
      </button>
      <div
        id={id}
        className="disclosure-motion"
        aria-hidden={!open}
        inert={!open}
      >
        <div className="disclosure-clip">
          <div className="machine-folder-content">{children}</div>
        </div>
      </div>
    </div>
  );
}
