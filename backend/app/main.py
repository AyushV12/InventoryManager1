from contextlib import asynccontextmanager
from decimal import Decimal

from fastapi import Depends, FastAPI, HTTPException, Response, status
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, selectinload

from .config import get_settings
from .database import Base, engine, get_db
from .models import Customer, Order, OrderItem, Product
from .schemas import CustomerCreate, CustomerOut, DashboardOut, OrderCreate, OrderOut, ProductCreate, ProductOut, ProductUpdate


@asynccontextmanager
async def lifespan(_: FastAPI):
    Base.metadata.create_all(bind=engine)
    yield


app = FastAPI(title="Inventory & Order API", version="1.0.0", lifespan=lifespan)
app.add_middleware(CORSMiddleware, allow_origins=get_settings().cors_origins,
                   allow_credentials=True, allow_methods=["*"], allow_headers=["*"])


def get_or_404(db: Session, model, object_id: int, label: str):
    obj = db.get(model, object_id)
    if obj is None:
        raise HTTPException(404, f"{label} not found")
    return obj


@app.get("/health")
def health():
    return {"status": "ok"}


@app.post("/products", response_model=ProductOut, status_code=201)
def create_product(payload: ProductCreate, db: Session = Depends(get_db)):
    product = Product(**payload.model_dump())
    db.add(product)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "SKU already exists")
    db.refresh(product)
    return product


@app.get("/products", response_model=list[ProductOut])
def list_products(db: Session = Depends(get_db)):
    return db.scalars(select(Product).order_by(Product.id.desc())).all()


@app.get("/products/{product_id}", response_model=ProductOut)
def get_product(product_id: int, db: Session = Depends(get_db)):
    return get_or_404(db, Product, product_id, "Product")


@app.put("/products/{product_id}", response_model=ProductOut)
def update_product(product_id: int, payload: ProductUpdate, db: Session = Depends(get_db)):
    product = get_or_404(db, Product, product_id, "Product")
    for key, value in payload.model_dump().items():
        setattr(product, key, value)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "SKU already exists")
    db.refresh(product)
    return product


@app.delete("/products/{product_id}", status_code=204)
def delete_product(product_id: int, db: Session = Depends(get_db)):
    db.delete(get_or_404(db, Product, product_id, "Product"))
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "Product is referenced by an order")
    return Response(status_code=204)


@app.post("/customers", response_model=CustomerOut, status_code=201)
def create_customer(payload: CustomerCreate, db: Session = Depends(get_db)):
    customer = Customer(**payload.model_dump())
    db.add(customer)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "Email already exists")
    db.refresh(customer)
    return customer


@app.get("/customers", response_model=list[CustomerOut])
def list_customers(db: Session = Depends(get_db)):
    return db.scalars(select(Customer).order_by(Customer.id.desc())).all()


@app.get("/customers/{customer_id}", response_model=CustomerOut)
def get_customer(customer_id: int, db: Session = Depends(get_db)):
    return get_or_404(db, Customer, customer_id, "Customer")


@app.delete("/customers/{customer_id}", status_code=204)
def delete_customer(customer_id: int, db: Session = Depends(get_db)):
    db.delete(get_or_404(db, Customer, customer_id, "Customer"))
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "Customer is referenced by an order")
    return Response(status_code=204)


def order_query():
    return select(Order).options(selectinload(Order.items).selectinload(OrderItem.product))


@app.post("/orders", response_model=OrderOut, status_code=201)
def create_order(payload: OrderCreate, db: Session = Depends(get_db)):
    get_or_404(db, Customer, payload.customer_id, "Customer")
    product_ids = [item.product_id for item in payload.items]
    products = db.scalars(select(Product).where(Product.id.in_(product_ids)).with_for_update()).all()
    product_map = {product.id: product for product in products}
    missing = set(product_ids) - set(product_map)
    if missing:
        raise HTTPException(404, f"Products not found: {sorted(missing)}")
    order = Order(customer_id=payload.customer_id)
    total = Decimal("0.00")
    for item in payload.items:
        product = product_map[item.product_id]
        if product.quantity < item.quantity:
            raise HTTPException(409, f"Insufficient stock for {product.name}; available: {product.quantity}")
        product.quantity -= item.quantity
        total += product.price * item.quantity
        order.items.append(OrderItem(product_id=product.id, quantity=item.quantity, unit_price=product.price))
    order.total_amount = total
    db.add(order)
    db.commit()
    return db.scalar(order_query().where(Order.id == order.id))


@app.get("/orders", response_model=list[OrderOut])
def list_orders(db: Session = Depends(get_db)):
    return db.scalars(order_query().order_by(Order.id.desc())).all()


@app.get("/orders/{order_id}", response_model=OrderOut)
def get_order(order_id: int, db: Session = Depends(get_db)):
    order = db.scalar(order_query().where(Order.id == order_id))
    if order is None:
        raise HTTPException(404, "Order not found")
    return order


@app.delete("/orders/{order_id}", status_code=204)
def cancel_order(order_id: int, db: Session = Depends(get_db)):
    order = db.scalar(order_query().where(Order.id == order_id).with_for_update())
    if order is None:
        raise HTTPException(404, "Order not found")
    for item in order.items:
        product = db.scalar(select(Product).where(Product.id == item.product_id).with_for_update())
        if product:
            product.quantity += item.quantity
    db.delete(order)
    db.commit()
    return Response(status_code=204)


@app.get("/dashboard", response_model=DashboardOut)
def dashboard(db: Session = Depends(get_db)):
    return DashboardOut(
        total_products=db.scalar(select(func.count()).select_from(Product)) or 0,
        total_customers=db.scalar(select(func.count()).select_from(Customer)) or 0,
        total_orders=db.scalar(select(func.count()).select_from(Order)) or 0,
        low_stock_products=db.scalar(select(func.count()).select_from(Product).where(Product.quantity <= 5)) or 0,
    )
