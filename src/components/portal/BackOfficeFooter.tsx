import pkg from "../../../package.json";

export const APP_VERSION: string = pkg.version;

/** The foot of every back-office page: who runs the portal, and its version. */
export function BackOfficeFooter({ company, showVersion = false }: { company: string; showVersion?: boolean }) {
  return (
    <footer className="bo-footer print:hidden">
      {showVersion && <span className="bo-version">version {APP_VERSION}</span>}
      <p>
        Powered by{" "}
        <a href="https://www.tertiaryinfotech.edu.sg/" target="_blank" rel="noopener noreferrer">
          {company}
        </a>{" "}
        © {new Date().getFullYear()}
      </p>
    </footer>
  );
}
