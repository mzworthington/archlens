package sim_test

import (
	"testing"

	"blueprint/resilience-engine/internal/model"
	"blueprint/resilience-engine/internal/sim"
)

func ecommerceSchema() model.SystemSchema {
	return model.SystemSchema{
		Nodes: []model.SystemNode{
			{EntityRef: "shop/web", Name: "Web App", Type: "web-app"},
			{EntityRef: "shop/mobile", Name: "Mobile App", Type: "mobile-app"},
			{EntityRef: "shop/api", Name: "API", Type: "microservice"},
			{EntityRef: "shop/payment", Name: "Payment", Type: "microservice"},
			{EntityRef: "shop/db", Name: "Database", Type: "database"},
		},
		Dependencies: []model.SystemDependency{
			{From: "shop/web", To: "shop/api"},
			{From: "shop/mobile", To: "shop/api"},
			{From: "shop/api", To: "shop/payment"},
			{From: "shop/api", To: "shop/db"},
		},
	}
}

func TestComputeBlastRadiusPropagatesUpstream(t *testing.T) {
	result := sim.ComputeBlastRadius(
		ecommerceSchema(),
		model.NodeFaultConfig{NodeID: "shop/payment", FaultType: "region-outage"},
		sim.BlastRadiusOptions{},
	)

	if result.Heat["shop/payment"] != 1 {
		t.Fatalf("expected payment heat 1, got %v", result.Heat["shop/payment"])
	}
	if result.Heat["shop/api"] <= 0 {
		t.Fatalf("expected api heat > 0")
	}
	if result.Heat["shop/web"] <= 0 {
		t.Fatalf("expected web heat > 0")
	}
	if _, ok := result.Heat["shop/db"]; ok {
		t.Fatalf("db should not be impacted")
	}
}

func TestRunSimulationDegradesSla(t *testing.T) {
	result := sim.RunSimulation(ecommerceSchema(), model.ChaosSpec{
		Faults: []model.NodeFaultConfig{
			{NodeID: "shop/payment", FaultType: "region-outage"},
		},
		EntryPoints: []string{"shop/web"},
	})

	if result.OverallSla >= 100 {
		t.Fatalf("expected degraded SLA, got %v", result.OverallSla)
	}
	if result.EntryPointSlas["shop/web"] >= 100 {
		t.Fatalf("expected degraded entry SLA")
	}
}

func TestDetectSpofs(t *testing.T) {
	spofs := sim.DetectSpofs(ecommerceSchema())
	found := false
	for _, id := range spofs {
		if id == "shop/api" {
			found = true
		}
	}
	if !found {
		t.Fatalf("expected shop/api to be flagged as SPOF")
	}
}

func TestGroupDependencyExpansion(t *testing.T) {
	schema := model.SystemSchema{
		Nodes: []model.SystemNode{
			{EntityRef: "demo/user", Type: "person"},
			{EntityRef: "demo/hub", Type: "group", Name: "Hub"},
			{EntityRef: "demo/api", Type: "microservice", ParentEntityRef: "demo/hub"},
			{EntityRef: "demo/db", Type: "database", ParentEntityRef: "demo/hub"},
		},
		Dependencies: []model.SystemDependency{
			{From: "demo/user", To: "demo/hub"},
		},
	}

	result := sim.RunSimulation(schema, model.ChaosSpec{
		Faults: []model.NodeFaultConfig{
			{NodeID: "demo/api", FaultType: "region-outage"},
		},
		EntryPoints: []string{"demo/user"},
	})

	if result.Heat["demo/user"] <= 0 {
		t.Fatalf("expected user to be impacted via group edge, heat=%v", result.Heat["demo/user"])
	}
}

func TestRunMonteCarloProducesStats(t *testing.T) {
	stats := sim.RunMonteCarlo(ecommerceSchema(), model.ChaosSpec{
		Faults: []model.NodeFaultConfig{
			{NodeID: "shop/payment", FaultType: "latency", Severity: ptr(0.5)},
		},
		EntryPoints: []string{"shop/web"},
	}, model.MonteCarloConfig{Iterations: 200, Seed: 1})

	if stats.Iterations != 200 {
		t.Fatalf("expected 200 iterations, got %d", stats.Iterations)
	}
	if stats.OverallSlaMean <= 0 || stats.OverallSlaMean > 100 {
		t.Fatalf("unexpected mean SLA %v", stats.OverallSlaMean)
	}
	if stats.OverallSlaP95 < stats.OverallSlaP5 {
		t.Fatalf("p95 should be >= p5")
	}
}

func ptr(v float64) *float64 { return &v }

func TestRunSimulationEmitsCallerSideSpofAdviceDeterministically(t *testing.T) {
	spec := model.ChaosSpec{
		Faults: []model.NodeFaultConfig{
			{NodeID: "shop/payment", FaultType: "region-outage"},
		},
		EntryPoints: []string{"shop/web", "shop/mobile"},
	}
	first := sim.RunSimulation(ecommerceSchema(), spec)
	for i := 0; i < 20; i++ {
		next := sim.RunSimulation(ecommerceSchema(), spec)
		if len(next.Advice) != len(first.Advice) {
			t.Fatalf("expected deterministic advice length, got %v vs %v", next.Advice, first.Advice)
		}
		for idx := range first.Advice {
			if next.Advice[idx] != first.Advice[idx] {
				t.Fatalf("non-deterministic advice at %d: %q vs %q", idx, next.Advice[idx], first.Advice[idx])
			}
		}
	}
}

func boolPtr(v bool) *bool { return &v }

func TestComputeBlastRadiusRepropagatesHigherSeverityPath(t *testing.T) {
	// Path 1 (shorter, attenuated): fault -> cached (LocalCache) -> mid -> entry
	//   cached = 1.0 * 0.75 * 0.5 = 0.375
	//   mid (via cached) = 0.375 * 0.75 = 0.28125
	// Path 2 (longer, amplified): fault -> direct -> retry (Retry) -> mid -> entry
	//   direct = 0.75
	//   retry = min(1, 0.75 * 0.75 * 1.2) = 0.675
	//   mid (via retry) = 0.675 * 0.75 = 0.50625 (> 0.28125)
	// entry must receive 0.50625 * 0.75 = 0.3796875, not 0.28125 * 0.75.
	schema := model.SystemSchema{
		Nodes: []model.SystemNode{
			{EntityRef: "app/entry", Type: "web-app"},
			{EntityRef: "app/mid", Type: "microservice"},
			{EntityRef: "app/cached", Type: "microservice", Resilience: &model.NodeResilience{LocalCache: boolPtr(true)}},
			{EntityRef: "app/direct", Type: "microservice"},
			{EntityRef: "app/retry", Type: "microservice", Resilience: &model.NodeResilience{Retry: boolPtr(true)}},
			{EntityRef: "app/fault", Type: "database"},
		},
		Dependencies: []model.SystemDependency{
			{From: "app/entry", To: "app/mid"},
			{From: "app/mid", To: "app/cached"},
			{From: "app/cached", To: "app/fault"},
			{From: "app/mid", To: "app/retry"},
			{From: "app/retry", To: "app/direct"},
			{From: "app/direct", To: "app/fault"},
		},
	}

	result := sim.ComputeBlastRadius(
		schema,
		model.NodeFaultConfig{NodeID: "app/fault", FaultType: "region-outage"},
		sim.BlastRadiusOptions{},
	)

	wantMid := 0.50625
	wantEntry := wantMid * 0.75
	if result.Heat["app/mid"] != wantMid {
		t.Fatalf("expected mid heat %v, got %v", wantMid, result.Heat["app/mid"])
	}
	if result.Heat["app/entry"] != wantEntry {
		t.Fatalf("expected entry heat %v, got %v", wantEntry, result.Heat["app/entry"])
	}
}

func TestComputeBlastRadiusBulkheadOnOneHopBoundsPropagation(t *testing.T) {
	// leaf (0) <- hop1 (Bulkhead, 1) <- hop2 (2) <- hop3 (3)
	schema := model.SystemSchema{
		Nodes: []model.SystemNode{
			{EntityRef: "chain/hop3", Type: "web-app"},
			{EntityRef: "chain/hop2", Type: "microservice"},
			{EntityRef: "chain/hop1", Type: "microservice", Resilience: &model.NodeResilience{Bulkhead: boolPtr(true)}},
			{EntityRef: "chain/leaf", Type: "database"},
		},
		Dependencies: []model.SystemDependency{
			{From: "chain/hop3", To: "chain/hop2"},
			{From: "chain/hop2", To: "chain/hop1"},
			{From: "chain/hop1", To: "chain/leaf"},
		},
	}

	result := sim.ComputeBlastRadius(
		schema,
		model.NodeFaultConfig{NodeID: "chain/leaf", FaultType: "region-outage"},
		sim.BlastRadiusOptions{},
	)

	if result.Heat["chain/hop1"] <= 0 {
		t.Fatalf("expected hop1 to be impacted")
	}
	if result.Heat["chain/hop2"] <= 0 {
		t.Fatalf("expected hop2 to be impacted")
	}
	if result.Heat["chain/hop3"] != 0 {
		t.Fatalf("expected bulkhead on hop1 to bound propagation before hop3, got %v", result.Heat["chain/hop3"])
	}
	if len(result.PropagationStoppedAt) != 1 || result.PropagationStoppedAt[0] != "chain/hop3" {
		t.Fatalf("expected propagationStoppedAt [chain/hop3], got %v", result.PropagationStoppedAt)
	}
}

func TestDetectSpofsChecksCallerCircuitBreakersAndDistinctCallers(t *testing.T) {
	// Duplicate edges from a single caller should not flag as SPOF.
	dupEdges := model.SystemSchema{
		Nodes: []model.SystemNode{
			{EntityRef: "a/web", Type: "web-app"},
			{EntityRef: "a/db", Type: "database"},
		},
		Dependencies: []model.SystemDependency{
			{From: "a/web", To: "a/db", Type: "direct-call"},
			{From: "a/web", To: "a/db", Type: "read-write"},
		},
	}
	if spofs := sim.DetectSpofs(dupEdges); len(spofs) != 0 {
		t.Fatalf("expected duplicate edges from 1 caller not to be SPOF, got %v", spofs)
	}

	// Callers with CircuitBreaker=true protect the shared dependency; target CB does not.
	protected := model.SystemSchema{
		Nodes: []model.SystemNode{
			{EntityRef: "b/web1", Type: "web-app", Resilience: &model.NodeResilience{CircuitBreaker: boolPtr(true)}},
			{EntityRef: "b/web2", Type: "web-app", Resilience: &model.NodeResilience{CircuitBreaker: boolPtr(true)}},
			{EntityRef: "b/db", Type: "database"},
		},
		Dependencies: []model.SystemDependency{
			{From: "b/web1", To: "b/db"},
			{From: "b/web2", To: "b/db"},
		},
	}
	if spofs := sim.DetectSpofs(protected); len(spofs) != 0 {
		t.Fatalf("expected caller-side circuit breakers to clear SPOF, got %v", spofs)
	}

	targetOnlyCB := model.SystemSchema{
		Nodes: []model.SystemNode{
			{EntityRef: "c/web1", Type: "web-app"},
			{EntityRef: "c/web2", Type: "web-app"},
			{EntityRef: "c/db", Type: "database", Resilience: &model.NodeResilience{CircuitBreaker: boolPtr(true)}},
		},
		Dependencies: []model.SystemDependency{
			{From: "c/web1", To: "c/db"},
			{From: "c/web2", To: "c/db"},
		},
	}
	if spofs := sim.DetectSpofs(targetOnlyCB); len(spofs) != 1 || spofs[0] != "c/db" {
		t.Fatalf("expected target-only CB still to be SPOF [c/db], got %v", spofs)
	}
}

func TestResolveEntryPointsIgnoresProvisionsAndExpandsGroups(t *testing.T) {
	schema := model.SystemSchema{
		Nodes: []model.SystemNode{
			{EntityRef: "g/user", Type: "person"},
			{EntityRef: "g/platform", Type: "group"},
			{EntityRef: "g/platform/api", Type: "microservice", ParentEntityRef: "g/platform"},
			{EntityRef: "g/iac", Type: "terraform"},
			{EntityRef: "g/db", Type: "database"},
		},
		Dependencies: []model.SystemDependency{
			{From: "g/user", To: "g/platform", Type: "direct-call"},
			{From: "g/platform/api", To: "g/db", Type: "read-write"},
			{From: "g/iac", To: "g/db", Type: "provisions"},
		},
	}

	result := sim.RunSimulation(schema, model.ChaosSpec{
		Faults: []model.NodeFaultConfig{{NodeID: "g/db", FaultType: "region-outage"}},
	})

	if _, ok := result.EntryPointSlas["g/platform/api"]; ok {
		t.Fatalf("grouped child g/platform/api should not be an entry point: %v", result.EntryPointSlas)
	}
	if _, ok := result.EntryPointSlas["g/platform"]; ok {
		t.Fatalf("called group g/platform should not be an entry point: %v", result.EntryPointSlas)
	}
	if _, ok := result.EntryPointSlas["g/user"]; !ok {
		t.Fatalf("expected g/user to be an entry point: %v", result.EntryPointSlas)
	}
}

func TestRunMonteCarloAllowsZeroJitter(t *testing.T) {
	stats := sim.RunMonteCarlo(ecommerceSchema(), model.ChaosSpec{
		Faults: []model.NodeFaultConfig{
			{NodeID: "shop/payment", FaultType: "latency", Severity: ptr(0.5)},
		},
		EntryPoints: []string{"shop/web"},
	}, model.MonteCarloConfig{Iterations: 50, Seed: 1, SeverityJitter: 0})

	if stats.OverallSlaP5 != stats.OverallSlaP95 || stats.OverallSlaP5 != stats.OverallSlaMean {
		t.Fatalf("expected zero-jitter Monte Carlo to have zero variance, got mean=%v p5=%v p95=%v",
			stats.OverallSlaMean, stats.OverallSlaP5, stats.OverallSlaP95)
	}
}

func TestComputeBlastRadiusBulkheadMeasuredFromBulkheadNode(t *testing.T) {
	// leaf (0) <- n1 (1) <- n2 (2) <- n3 (3, Bulkhead) <- n4 (4) <- n5 (5)
	schema := model.SystemSchema{
		Nodes: []model.SystemNode{
			{EntityRef: "deep/n5", Type: "web-app"},
			{EntityRef: "deep/n4", Type: "microservice"},
			{EntityRef: "deep/n3", Type: "microservice", Resilience: &model.NodeResilience{Bulkhead: boolPtr(true)}},
			{EntityRef: "deep/n2", Type: "microservice"},
			{EntityRef: "deep/n1", Type: "microservice"},
			{EntityRef: "deep/leaf", Type: "database"},
		},
		Dependencies: []model.SystemDependency{
			{From: "deep/n5", To: "deep/n4"},
			{From: "deep/n4", To: "deep/n3"},
			{From: "deep/n3", To: "deep/n2"},
			{From: "deep/n2", To: "deep/n1"},
			{From: "deep/n1", To: "deep/leaf"},
		},
	}

	result := sim.ComputeBlastRadius(
		schema,
		model.NodeFaultConfig{NodeID: "deep/leaf", FaultType: "region-outage"},
		sim.BlastRadiusOptions{},
	)

	if result.Heat["deep/n3"] <= 0 {
		t.Fatalf("expected bulkhead node n3 to be impacted")
	}
	if result.Heat["deep/n4"] <= 0 {
		t.Fatalf("expected 1 hop past bulkhead (n4) to be impacted")
	}
	if result.Heat["deep/n5"] != 0 {
		t.Fatalf("expected 2 hops past bulkhead (n5) to be stopped, got %v", result.Heat["deep/n5"])
	}
	if len(result.PropagationStoppedAt) != 1 || result.PropagationStoppedAt[0] != "deep/n5" {
		t.Fatalf("expected propagationStoppedAt [deep/n5], got %v", result.PropagationStoppedAt)
	}
}

func TestComputeBlastRadiusDeduplicatesPropagationStoppedAt(t *testing.T) {
	schema := model.SystemSchema{
		Nodes: []model.SystemNode{
			{EntityRef: "dup/caller", Type: "web-app", Resilience: &model.NodeResilience{CircuitBreaker: boolPtr(true)}},
			{EntityRef: "dup/a", Type: "microservice"},
			{EntityRef: "dup/b", Type: "microservice"},
			{EntityRef: "dup/leaf", Type: "database"},
		},
		Dependencies: []model.SystemDependency{
			{From: "dup/caller", To: "dup/a"},
			{From: "dup/caller", To: "dup/b"},
			{From: "dup/a", To: "dup/leaf"},
			{From: "dup/b", To: "dup/leaf"},
		},
	}

	result := sim.ComputeBlastRadius(
		schema,
		model.NodeFaultConfig{NodeID: "dup/leaf", FaultType: "region-outage"},
		sim.BlastRadiusOptions{},
	)

	if len(result.PropagationStoppedAt) != 1 || result.PropagationStoppedAt[0] != "dup/caller" {
		t.Fatalf("expected deduplicated propagationStoppedAt [dup/caller], got %v", result.PropagationStoppedAt)
	}
}

func TestComputeBlastRadiusShorterHopPathNotPruned(t *testing.T) {
	// Path 1 (longer, processed first): leaf -> p1 (LocalCache) -> p2 (Retry) -> mid -> entry
	//   Wait: use equal severity at mid!
	//   leaf -> a (LocalCache, 0.375) -> b (Retry, 0.3375) -> mid (0.253125)
	//   vs leaf -> c (0.75) -> mid? No, shorter path with equal severity:
	//   If mid is reached via 2 hops with severity S and 1 hop with severity S,
	//   Wait: with heatDecay=0.75, 1 hop is 0.75*S0, 2 hops with Retry is 0.75*0.75*1.2 = 0.675.
	//   With LocalCache+Retry on 1 hop: 0.75 * 0.5 * 1.2 = 0.45.
	//   Instead, we can test directly: any shorter path with equal severity has more remainingHops.
	//   leaf (1.0) -> slow (Retry? no, 0.75) -> ...
	//   Actually: node `join` has Bulkhead=false; `p1` has 2 hops to `join`, `p2` has 1 hop to `join`.
	//   If `join` is reached via `p1` (severity=0.75*0.75*1.2=0.675? no, 0.75 > 0.675).
	//   With fault severity 1.0:
	//   Path A (2 hops): leaf -> a (Retry, min(1, 0.75*1.2)=0.9) -> join (0.9*0.75=0.675)
	//   Path B (1 hop):  leaf -> join (Bulkhead=false, 0.75) -> 0.75 > 0.675.
	//   With LocalCache on Path B? 0.75 * 0.5 = 0.375.
	//   What if Path A (2 hops, Bulkhead on a): leaf -> a (Bulkhead, rem=1) -> join (rem=0),
	//   and Path B (2 hops, no Bulkhead): leaf -> b -> join (rem=MaxInt-2).
	//   Both have severity = 0.75 * 0.75 = 0.5625!
	//   Path A is processed first (rem=0), so join is recorded with severity=0.5625, rem=0.
	//   Path B is processed second (rem=MaxInt-2), with equal severity=0.5625.
	//   If shorter/higher-budget path was pruned, `entry` (upstream of `join`) would be stopped!
	//   With the fix, Path B is NOT pruned, so `entry` IS impacted!
	schema := model.SystemSchema{
		Nodes: []model.SystemNode{
			{EntityRef: "sh/entry", Type: "web-app"},
			{EntityRef: "sh/join", Type: "microservice"},
			{EntityRef: "sh/a", Type: "microservice", Resilience: &model.NodeResilience{Bulkhead: boolPtr(true)}},
			{EntityRef: "sh/b", Type: "microservice"},
			{EntityRef: "sh/leaf", Type: "database"},
		},
		Dependencies: []model.SystemDependency{
			{From: "sh/entry", To: "sh/join"},
			{From: "sh/join", To: "sh/a"},
			{From: "sh/join", To: "sh/b"},
			{From: "sh/a", To: "sh/leaf"},
			{From: "sh/b", To: "sh/leaf"},
		},
	}

	result := sim.ComputeBlastRadius(
		schema,
		model.NodeFaultConfig{NodeID: "sh/leaf", FaultType: "region-outage"},
		sim.BlastRadiusOptions{},
	)

	if result.Heat["sh/entry"] <= 0 {
		t.Fatalf("expected sh/entry to be impacted via un-bulkheaded path sh/b, got %v", result.Heat["sh/entry"])
	}
}

func TestResolveEntryPointsExcludesGroups(t *testing.T) {
	schema := model.SystemSchema{
		Nodes: []model.SystemNode{
			{EntityRef: "grp/uncalled-group", Type: "group", Name: "Uncalled Group"},
			{EntityRef: "grp/web", Type: "web-app", Name: "Web"},
			{EntityRef: "grp/db", Type: "database", Name: "DB"},
		},
		Dependencies: []model.SystemDependency{
			{From: "grp/web", To: "grp/db"},
		},
	}

	result := sim.RunSimulation(schema, model.ChaosSpec{
		Faults: []model.NodeFaultConfig{{NodeID: "grp/db", FaultType: "region-outage"}},
	})

	if _, ok := result.EntryPointSlas["grp/uncalled-group"]; ok {
		t.Fatalf("group node should not be treated as entry point: %v", result.EntryPointSlas)
	}
	if _, ok := result.EntryPointSlas["grp/web"]; !ok {
		t.Fatalf("expected grp/web to be an entry point: %v", result.EntryPointSlas)
	}
}

func TestRunSimulationHonorsSafeguardsOverrideInSpofsAndAdvice(t *testing.T) {
	result := sim.RunSimulation(ecommerceSchema(), model.ChaosSpec{
		Faults: []model.NodeFaultConfig{{NodeID: "shop/payment", FaultType: "region-outage"}},
		Safeguards: map[string]model.NodeSafeguards{
			"shop/web":    {CircuitBreaker: boolPtr(true)},
			"shop/mobile": {CircuitBreaker: boolPtr(true)},
		},
	})

	for _, spof := range result.Spofs {
		if spof == "shop/api" {
			t.Fatalf("expected shop/api not to be SPOF when callers have CircuitBreaker override, got %v", result.Spofs)
		}
	}
}

func TestRunMonteCarloCapsIterations(t *testing.T) {
	stats := sim.RunMonteCarlo(ecommerceSchema(), model.ChaosSpec{
		Faults:      []model.NodeFaultConfig{{NodeID: "shop/payment", FaultType: "region-outage"}},
		EntryPoints: []string{"shop/web"},
	}, model.MonteCarloConfig{Iterations: 50000, Seed: 1})

	if stats.Iterations != 10000 {
		t.Fatalf("expected iterations to be capped at 10000, got %d", stats.Iterations)
	}
}
