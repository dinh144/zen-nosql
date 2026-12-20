import Chat from "./chat";

export default function AssistantPanel({ buyer }: { buyer: boolean }) {
  return <Chat buyer={buyer} enhanced={process.env.ZEN_CHAT_SURFACE !== "native"} />;
}
