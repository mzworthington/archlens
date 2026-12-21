package sim

import (
	"math"

	"blueprint/resilience-engine/internal/graph"
	"blueprint/resilience-engine/internal/model"
)

const (
	heatDecay        = 0.75
	localCacheFactor = 0.5
	retryAmplifier   = 1.2
	bulkheadMaxHops  = 2
)

type BlastRadiusOptions struct {
	Safeguards map[string]model.NodeSafeguards
}

type BlastRadiusResult struct {
	Heat                 map[string]float64
	ImpactedNodes        []string
	PropagationStoppedAt []string
}

type queueItem struct {
	nodeID        string
	severity      float64
	remainingHops int
}

type nodeVisitState struct {
	severity      float64
	remainingHops int
}

func safeguardsFor(
	nodeID string,
	options BlastRadiusOptions,
	schema model.SystemSchema,
) model.NodeSafeguards {
	if options.Safeguards != nil {
		if sg, ok := options.Safeguards[nodeID]; ok {
			return sg
		}
	}

	for _, node := range schema.Nodes {
		if node.EntityRef != nodeID {
			continue
		}
		return model.ResilienceSafeguardsForNode(node)
	}

	return model.NodeSafeguards{}
}

func boolVal(v *bool) bool {
	return v != nil && *v
}

// ComputeBlastRadius propagates failure impact upstream from a faulted node.
func ComputeBlastRadius(
	schema model.SystemSchema,
	fault model.NodeFaultConfig,
	options BlastRadiusOptions,
) BlastRadiusResult {
	nodeIDs := make(map[string]struct{}, len(schema.Nodes))
	for _, node := range schema.Nodes {
		nodeIDs[node.EntityRef] = struct{}{}
	}

	if _, ok := nodeIDs[fault.NodeID]; !ok {
		return BlastRadiusResult{
			Heat:          map[string]float64{},
			ImpactedNodes: []string{},
		}
	}

	dependents := graph.BuildDependents(schema)
	heat := make(map[string]float64)
	stoppedSet := make(map[string]struct{})
	baseSeverity := resolveFaultSeverity(fault)

	heat[fault.NodeID] = baseSeverity
	queue := []queueItem{{nodeID: fault.NodeID, severity: baseSeverity, remainingHops: math.MaxInt}}
	bestProcessed := make(map[string]nodeVisitState)

	for len(queue) > 0 {
		current := queue[0]
		queue = queue[1:]
		if prev, seen := bestProcessed[current.nodeID]; seen {
			if current.severity < prev.severity || (current.severity == prev.severity && current.remainingHops <= prev.remainingHops) {
				continue
			}
		}
		bestProcessed[current.nodeID] = nodeVisitState{severity: current.severity, remainingHops: current.remainingHops}

		for _, callerID := range dependents[current.nodeID] {
			callerSafeguards := safeguardsFor(callerID, options, schema)

			if boolVal(callerSafeguards.CircuitBreaker) {
				stoppedSet[callerID] = struct{}{}
				existing := heat[callerID]
				localSeverity := math.Max(existing, current.severity*heatDecay)
				heat[callerID] = localSeverity
				continue
			}

			if current.remainingHops <= 0 {
				stoppedSet[callerID] = struct{}{}
				continue
			}

			propagated := current.severity * heatDecay
			if boolVal(callerSafeguards.LocalCache) {
				propagated *= localCacheFactor
			}
			if boolVal(callerSafeguards.Retry) {
				propagated = math.Min(1, propagated*retryAmplifier)
			}

			// Measure bulkhead hop budget from the bulkhead node itself.
			nextRemainingHops := current.remainingHops - 1
			if boolVal(callerSafeguards.Bulkhead) && bulkheadMaxHops-1 < nextRemainingHops {
				nextRemainingHops = bulkheadMaxHops - 1
			}

			existing := heat[callerID]
			merged := math.Min(1, math.Max(existing, propagated))
			heat[callerID] = merged
			queue = append(queue, queueItem{
				nodeID:        callerID,
				severity:      merged,
				remainingHops: nextRemainingHops,
			})
		}
	}

	impacted := make([]string, 0, len(heat))
	for id, intensity := range heat {
		if intensity > 0 {
			impacted = append(impacted, id)
		}
	}

	return BlastRadiusResult{
		Heat:                 heat,
		ImpactedNodes:        impacted,
		PropagationStoppedAt: sortedMapKeys(stoppedSet),
	}
}
