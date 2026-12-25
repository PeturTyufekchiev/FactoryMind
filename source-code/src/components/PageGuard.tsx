import { Component, type ReactNode } from "react";
import { Note, Panel } from "./ui";

/**
 * Keeps the rest of the screen when a part cannot be shown. Most often it is a
 * tab left open since before a new version: the file it asks for is gone.
 */
export class PageGuard extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <Panel title="Страницата не се зареди">
        <div role="alert">
          <Note tone="warning">
            Проверете интернет връзката и презаредете. Записаните данни не са
            изгубени.
          </Note>
        </div>
        <button
          className="button primary"
          type="button"
          onClick={() => window.location.reload()}
        >
          Презареди
        </button>
      </Panel>
    );
  }
}
