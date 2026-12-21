package graph_test

import (
	"reflect"
	"testing"

	"blueprint/resilience-engine/internal/graph"
	"blueprint/resilience-engine/internal/model"
)

func TestExpandEndpointsNestedGroupsAndCycleGuard(t *testing.T) {
	schema := model.SystemSchema{
		Nodes: []model.SystemNode{
			{EntityRef: "g/outer", Type: "group"},
			{EntityRef: "g/inner", Type: "group", ParentEntityRef: "g/outer"},
			{EntityRef: "g/svc", Type: "microservice", ParentEntityRef: "g/inner"},
			{EntityRef: "g/db", Type: "database", ParentEntityRef: "g/outer"},
			{EntityRef: "g/cycle-a", Type: "group", ParentEntityRef: "g/cycle-b"},
			{EntityRef: "g/cycle-b", Type: "group", ParentEntityRef: "g/cycle-a"},
		},
	}

	got := graph.ExpandEndpoints("g/outer", schema)
	want := []string{"g/svc", "g/db"}
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("expected %v, got %v", want, got)
	}

	cycleGot := graph.ExpandEndpoints("g/cycle-a", schema)
	cycleWant := []string{"g/cycle-a"}
	if !reflect.DeepEqual(cycleGot, cycleWant) {
		t.Fatalf("expected empty cycle group to fall back to %v, got %v", cycleWant, cycleGot)
	}
}
