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
