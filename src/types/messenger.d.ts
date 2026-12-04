// messenger.d.ts — hand-written types for the slice of the Thunderbird
// MailExtension API this add-on uses. Deliberately narrow: only what the code
// calls. Every function here is exercised by `bun run smoke` against a real
// Thunderbird (last run: 161.0, MV3). New entries: look them up in
// https://webextension-api.thunderbird.net/ and add them to the smoke test.

declare namespace messenger {
  namespace runtime {
    interface InstalledDetails {
      reason: "install" | "update" | "browser_update";
      previousVersion?: string;
    }
    const onInstalled: {
      addListener(cb: (details: InstalledDetails) => void): void;
    };
    function getManifest(): { version: string; name: string };
  }

  namespace tabs {
    interface Tab {
      id?: number;
      windowId?: number;
      type?: string;
      active: boolean;
    }
    function query(q: { active?: boolean; currentWindow?: boolean; lastFocusedWindow?: boolean }): Promise<Tab[]>;
  }

  namespace compose {
    /** An attachment in a compose window. Has no MIME type — read it from the File. */
    interface ComposeAttachment {
      id: number;
      name: string;
      size: number;
    }
    function listAttachments(tabId: number): Promise<ComposeAttachment[]>;
    function getAttachmentFile(attachmentId: number): Promise<File>;
  }

  namespace messages {
    interface MessageHeader {
      id: number;
      subject: string;
      author: string;
    }
    interface MessageAttachment {
      contentType: string;
      name: string;
      partName: string;
      size: number;
    }
    function listAttachments(messageId: number): Promise<MessageAttachment[]>;
    function getAttachmentFile(messageId: number, partName: string): Promise<File>;
  }

  namespace messageDisplay {
    /** MV3 returns a MessageList; MV2 returned a plain array — accept both. */
    function getDisplayedMessages(
      tabId?: number,
    ): Promise<{ messages: messages.MessageHeader[] } | messages.MessageHeader[]>;
  }
}
