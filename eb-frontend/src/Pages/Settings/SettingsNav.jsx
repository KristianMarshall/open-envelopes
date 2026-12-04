// The list of Settings' sections, in their groups (sections.jsx): beside the
// open section on a wide page, or on its own, with each section's
// description, as the Settings page on a narrow one (Layout/SettingsLayout).
import {
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  ListSubheader,
} from "@mui/material";
import { ChevronRight } from "@mui/icons-material";
import { NavLink } from "react-router";

export default function SettingsNav({ groups, current, descriptions }) {
  return (
    <nav aria-label="Settings">
      {groups.map((group) => (
        <List
          key={group.title}
          dense={!descriptions}
          subheader={
            <ListSubheader disableSticky sx={{ bgcolor: "transparent", lineHeight: "2.5rem" }}>
              {group.title}
            </ListSubheader>
          }
        >
          {group.sections.map(({ path, title, description, Icon }) => (
            <ListItemButton
              key={path}
              component={NavLink}
              nativeButton={false}
              to={`/settings/${path}`}
              // The getting-started tour points at it (tours.js)
              data-tour={`settings-${path}`}
              selected={path === current}
            >
              <ListItemIcon>
                <Icon />
              </ListItemIcon>
              <ListItemText
                primary={title}
                secondary={descriptions ? description : undefined}
              />
              {descriptions && <ChevronRight sx={{ color: "text.secondary" }} />}
            </ListItemButton>
          ))}
        </List>
      ))}
    </nav>
  );
}
