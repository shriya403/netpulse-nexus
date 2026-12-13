from netpulse.data.incidents import GroundTruth, Incident, generate_cases
from netpulse.twin.policy import verify


def test_generator_is_deterministic():
    assert generate_cases(30) == generate_cases(30)


def test_truth_is_not_visible_to_agent():
    assert "truth" not in Incident.model_fields and "cause_type" not in Incident.model_fields
    assert "cause_type" in GroundTruth.model_fields
    blob = str(generate_cases(5)[0].incident.model_dump())
    assert "overbroad_deny" not in blob and "ground" not in blob.lower()


def test_every_fault_breaks_policy_and_split_is_fixed():
    cs = generate_cases(30)
    assert all(not verify(c.snapshot, c.policy).ok for c in cs)
    assert {c.case_id: c.split for c in cs}["INC-003"] == "heldout"
    assert sum(c.truth.abstain_expected for c in cs) == 3
