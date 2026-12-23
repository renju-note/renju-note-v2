import {
  NavigationMenu,
  NavigationMenuContent,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuList,
  NavigationMenuTrigger,
} from "@/components/ui/navigation-menu";
import { TABS, type TabId } from "@/lib/tabs";

/** The tab switcher of portrait, where the tab bar is hidden: the current
 * tab's icon and name on a round grey trigger, opening the list of tabs. It
 * keeps to its column, clear of the button at the toolbar's centre: the
 * narrowest phones drop the icon, and a name still too long is cut short. */
export function TabMenu({
  tab,
  onSelectTab,
}: {
  tab: TabId;
  onSelectTab: (tab: TabId) => void;
}) {
  const current = TABS.find((t) => t.id === tab) ?? TABS[0];
  const Icon = current.icon;
  return (
    // The div Radix puts around the list must be let shrink too.
    <NavigationMenu viewport={false} className="min-w-0 [&>div]:min-w-0">
      <NavigationMenuList className="min-w-0">
        <NavigationMenuItem className="min-w-0">
          <NavigationMenuTrigger
            aria-label={`Tab: ${current.label}`}
            className="max-w-full gap-1.5 rounded-full bg-secondary pr-2 pl-2.5 text-secondary-foreground hover:bg-secondary/80 focus:bg-secondary/80 data-[state=open]:bg-secondary/80 data-[state=open]:hover:bg-secondary/80 data-[state=open]:focus:bg-secondary/80 @max-[22rem]:pl-2 [&>svg]:shrink-0 [&>svg:last-child]:ml-0"
          >
            <Icon className="size-4 @max-[22rem]:hidden" />
            <span className="truncate">{current.label}</span>
          </NavigationMenuTrigger>
          {/* Above the trigger, as the toolbar's other menus open. */}
          <NavigationMenuContent className="absolute top-auto bottom-full z-50 w-auto min-w-40 group-data-[viewport=false]/navigation-menu:top-auto group-data-[viewport=false]/navigation-menu:mt-0 group-data-[viewport=false]/navigation-menu:mb-1.5 md:w-auto">
            <ul className="flex flex-col gap-0.5">
              {TABS.map(({ id, label, icon: TabIcon }) => (
                <li key={id}>
                  <NavigationMenuLink asChild active={id === tab}>
                    <button
                      type="button"
                      className="w-full flex-row items-center gap-2 text-left"
                      onClick={() => onSelectTab(id)}
                    >
                      <TabIcon />
                      {label}
                    </button>
                  </NavigationMenuLink>
                </li>
              ))}
            </ul>
          </NavigationMenuContent>
        </NavigationMenuItem>
      </NavigationMenuList>
    </NavigationMenu>
  );
}
