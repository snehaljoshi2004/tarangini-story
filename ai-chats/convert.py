# Turns a Claude chat export (JSON) into a Markdown file.
# Use:  python convert.py conversations.json
# If the file holds many chats:  python convert.py conversations.json "part of the chat title"
import json
import sys


def title_of(chat):
    return chat.get("name") or chat.get("title") or "Untitled chat"


def messages_of(chat):
    return chat.get("chat_messages") or chat.get("messages") or []


def text_of(message):
    parts = []
    content = message.get("content")
    if isinstance(content, str):
        parts.append(content)
    for block in content if isinstance(content, list) else []:
        if isinstance(block, str):
            parts.append(block)
        elif block.get("type") == "text":
            parts.append(block.get("text") or "")
        elif block.get("type") == "tool_use":
            parts.append(f"*[Claude used a tool: {block.get('name')}]*")
    if not "".join(parts).strip():
        parts = [message.get("text") or ""]

    # Files sent with the message, with their text when the export has it
    seen = set()
    for file in (message.get("attachments") or []) + (message.get("files") or []):
        name = file.get("file_name") or "pasted text"
        if name in seen:
            continue
        seen.add(name)
        parts.append(f"**Attached file: {name}**")
        if file.get("extracted_content"):
            parts.append("~~~~\n" + file["extracted_content"] + "\n~~~~")
    return "\n\n".join(p for p in parts if p.strip())


if len(sys.argv) < 2:
    sys.exit('Use: python convert.py conversations.json "part of the chat title"')

with open(sys.argv[1], encoding="utf-8-sig") as f:
    data = json.load(f)

# Find the chats: a list of chats, a list of messages, or one chat
if isinstance(data, dict):
    data = data.get("conversations") or [data]
if data and not messages_of(data[0]) and ("role" in data[0] or "sender" in data[0]):
    data = [{"name": "Claude chat", "messages": data}]
chats = [c for c in data if messages_of(c)]

if len(sys.argv) > 2:
    chats = [c for c in chats if sys.argv[2].lower() in title_of(c).lower()]

if len(chats) != 1:
    print(f"Found {len(chats)} chats. Run again with part of the right title in quotes:")
    for c in chats:
        print(" -", title_of(c), f"({len(messages_of(c))} messages)")
    sys.exit(1)

chat = chats[0]
lines = [f"# {title_of(chat)}\n\nConverted from the JSON export with a small script. The messages are unedited. Tool outputs are left out."]
counts = {"You": 0, "Claude": 0}
empty = 0
for message in messages_of(chat):
    sender = message.get("sender") or message.get("role")
    name = "You" if sender in ("human", "user") else "Claude"
    text = text_of(message)
    counts[name] += 1
    if not text:
        empty += 1
        text = "*[No text in the export for this message]*"
    lines.append(f"## {name}\n\n{text}")

with open("claude-chat.md", "w", encoding="utf-8") as f:
    f.write("\n\n---\n\n".join(lines) + "\n")

print(f"Saved claude-chat.md: {counts['You']} messages from you, {counts['Claude']} from Claude, {empty} without text")