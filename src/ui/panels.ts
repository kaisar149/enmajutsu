/** Pin state for the two side panels, shared by every workshop that has them. */
export interface PanelPin { pinned: boolean; onPin: (pinned: boolean) => void }
export interface Panels { left: PanelPin; right: PanelPin }
