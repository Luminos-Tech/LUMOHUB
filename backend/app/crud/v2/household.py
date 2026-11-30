from sqlalchemy import select
from sqlalchemy.orm import Session
from app.models.v2 import Household, HouseholdMember

def require_member(db: Session, household_id: int, user_id: int, *, owner: bool = False):
    result = db.scalar(select(HouseholdMember).where(
        HouseholdMember.household_id == household_id,
        HouseholdMember.user_id == user_id,
    ).with_for_update(read=True))
    if result is None or (owner and result.role != "owner"):
        raise PermissionError("HOUSEHOLD_FORBIDDEN")
    return result

def create_household(db: Session, user_id: int, *, name: str, timezone: str):
    household = Household(name=name, timezone=timezone)
    db.add(household)
    db.flush()
    db.add(HouseholdMember(household_id=household.id, user_id=user_id, role="owner"))
    db.flush()
    return household

def list_households(db: Session, user_id: int):
    return list(db.scalars(select(Household).join(HouseholdMember).where(
        HouseholdMember.user_id == user_id,
    ).order_by(Household.id)))
