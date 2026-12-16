import Button from "../ui/Button";
import { GROUP_TABS } from "./GroupsData";
import { TabIcon } from "./GroupsPrimitives";

export default function GroupTabs({
  tab,
  sent,
  received = [],
  saved = [],
  onChange,
  onKeyDown,
}) {
  const tabIndex = GROUP_TABS.findIndex((item) => item.id === tab);

  const badgeCount = (id) => {
    if (id === "sent") return sent.length;
    if (id === "received") return received.length;
    if (id === "saved") return saved.length;
    return 0;
  };

  return (
    <div
      className="gtabs"
      role="tablist"
      aria-label="Groups"
      style={{ "--i": tabIndex }}
      onKeyDown={onKeyDown}
    >
      <span className="gtab-thumb" aria-hidden="true" />
      {GROUP_TABS.map((item) => {
        const count = badgeCount(item.id);
        return (
          <Button
            key={item.id}
            type="button"
            variant="ghost"
            size="small"
            role="tab"
            id={`gtab-${item.id}`}
            aria-selected={tab === item.id}
            aria-controls="gpanel"
            tabIndex={tab === item.id ? 0 : -1}
            className={`gtab${tab === item.id ? " on" : ""}`}
            onClick={() => onChange(item.id)}
          >
            <TabIcon name={item.id} />
            <span>{item.label}</span>
            {count > 0 && <span className="gtab-badge">{count}</span>}
          </Button>
        );
      })}
    </div>
  );
}
