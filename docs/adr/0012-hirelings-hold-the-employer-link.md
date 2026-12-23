# The Hireling holds the only link to its Employer

A Hireling stores its Employer (`retainer.managerid`), and an Employer's list of Hirelings is worked out from the actors in the world that name it. Before this, the Employer also stored a list of ids. The two sides needed two updates on two actors, so a player who owned only one of them left the link half made, and deleting or releasing an actor could leave a stale id on the other side.

The reference is a `ForeignDocumentField`, because both actors are world actors. It reads as the Employer, or as nothing when that actor is not in the world.

## Considered Options

- **Keep both sides and repair them when they disagree.** This keeps a stored order for the list, but every hire and release still needs two updates and permission on both actors, and something has to notice the disagreement.
- **Store the list on the Employer only.** Finding a Hireling's Employer then means searching every list, and nothing stops two Employers from listing the same Hireling.
- **A `DocumentUUIDField` on the Hireling.** It can also point into compendiums, which a Hireling never needs, and it reads as a string that still has to be resolved.

## Consequences

- An Employer's list has no stored order, so it is sorted for display.
- Working out the list scans every world actor. That takes about 1.5 ms for 20,000 actors, so there is no cache, but it must not run during data preparation.
- An Employer's sheet has to re-render when a Hireling changes Employer or is deleted, because nothing on the Employer itself changes.
- A duplicated Hireling keeps its Employer and shows up as another Hireling.
