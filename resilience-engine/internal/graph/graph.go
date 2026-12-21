package graph

import "blueprint/resilience-engine/internal/model"

func isGroup(schema model.SystemSchema, ref string) bool {
	for _, node := range schema.Nodes {
		if node.EntityRef == ref {
			return node.Type == "group"
		}
	}
	return false
}

func childrenOfGroup(parentID string, schema model.SystemSchema) []string {
	children := make([]string, 0)
	visited := map[string]struct{}{parentID: {}}
	collectGroupChildren(parentID, schema, visited, &children)
	return children
}

func collectGroupChildren(
	parentID string,
	schema model.SystemSchema,
	visited map[string]struct{},
	out *[]string,
) {
	for _, node := range schema.Nodes {
		if node.ParentEntityRef != parentID {
			continue
		}
		if _, seen := visited[node.EntityRef]; seen {
			continue
		}
		visited[node.EntityRef] = struct{}{}
		if node.Type == "group" {
			collectGroupChildren(node.EntityRef, schema, visited, out)
			continue
		}
		*out = append(*out, node.EntityRef)
	}
}

// ExpandEndpoints expands a group ref into its child entity refs, or returns the ref itself.
func ExpandEndpoints(ref string, schema model.SystemSchema) []string {
	if !isGroup(schema, ref) {
		return []string{ref}
	}
	children := childrenOfGroup(ref, schema)
	if len(children) == 0 {
		return []string{ref}
	}
	return children
}

// BuildDependents maps dependency target -> callers (upstream), expanding group boundaries.
// Skips provisions (and other non-runtime) edges so IaC declarations are not blast-radius callers.
func BuildDependents(schema model.SystemSchema) map[string][]string {
	nodeIDs := make(map[string]struct{}, len(schema.Nodes))
	for _, node := range schema.Nodes {
		nodeIDs[node.EntityRef] = struct{}{}
	}

	dependents := make(map[string][]string)
	for _, dep := range schema.Dependencies {
		if !IsAvailabilityPropagatingDependency(dep.Type) {
			continue
		}
		sources := ExpandEndpoints(dep.From, schema)
		targets := ExpandEndpoints(dep.To, schema)
		for _, target := range targets {
			if _, ok := nodeIDs[target]; !ok {
				continue
			}
			for _, source := range sources {
				if _, ok := nodeIDs[source]; !ok {
					continue
				}
				dependents[target] = append(dependents[target], source)
			}
		}
	}
	return dependents
}

func ResolveFaultTargets(nodeID string, schema model.SystemSchema) []string {
	if !isGroup(schema, nodeID) {
		return []string{nodeID}
	}
	children := childrenOfGroup(nodeID, schema)
	if len(children) == 0 {
		return []string{nodeID}
	}
	return children
}
