// Extra MailExtension APIs used ONLY by the smoke test (src/smoke/). They need
// permissions the release manifest does not request — do not call them from
// release code. Shapes verified by the smoke run against Thunderbird 161.

declare namespace messenger.compose {
  function beginNew(details: {
    subject?: string;
    attachments?: { file: File; name?: string }[];
  }): Promise<messenger.tabs.Tab>;
}

declare namespace messenger.accounts {
  function list(
    includeSubFolders?: boolean,
  ): Promise<{ id: string; type: string; name: string; rootFolder?: { id: string } }[]>;
}

declare namespace messenger.folders {
  function create(parent: string, name: string): Promise<{ id: string; name: string }>;
}

declare namespace messenger.messageDisplay {
  function open(props: { messageId: number; location?: "tab" | "window" }): Promise<messenger.tabs.Tab>;
}

declare namespace messenger.tabs {
  function create(props: { url: string; active?: boolean }): Promise<messenger.tabs.Tab>;
  function remove(tabId: number): Promise<void>;
}

declare namespace messenger.extension {
  function getViews(filter?: { type?: "tab" | "popup" }): Window[];
}
