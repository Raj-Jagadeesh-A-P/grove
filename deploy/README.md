# Deploying Hosting Parties on K3s + Knative + Caddy

## 1. Install K3s (on your self-hosted server)

```bash
curl -sfL https://get.k3s.io | sh -s - --disable traefik
export KUBECONFIG=/etc/rancher/k3s/k3s.yaml
```

## 2. Install Knative Serving + Kourier Ingress

```bash
kubectl apply -f https://github.com/knative/serving/releases/latest/download/serving-crds.yaml
kubectl apply -f https://github.com/knative/serving/releases/latest/download/serving-core.yaml
kubectl apply -f https://github.com/knative/net-kourier/releases/latest/download/kourier.yaml
kubectl patch configmap/config-network \
  --namespace knative-serving \
  --type merge \
  --patch '{"data":{"ingress-class":"kourier.ingress.networking.knative.dev"}}'
```

## 3. Build & Push Images

Update image references in `deploy/k3s/frontend.yaml` and `deploy/knative/backend-service.yaml`:

```bash
docker build -t ghcr.io/your-org/hosting-parties-backend:latest ./backend
docker build -t ghcr.io/your-org/hosting-parties-frontend:latest ./frontend
docker push ghcr.io/your-org/hosting-parties-backend:latest
docker push ghcr.io/your-org/hosting-parties-frontend:latest
```

## 4. Configure Secrets & Apply Manifests

```bash
kubectl apply -f deploy/k3s/namespace.yaml
cp deploy/k3s/secrets.example.yaml deploy/k3s/secrets.yaml
# Edit deploy/k3s/secrets.yaml with strong passwords and keys
kubectl apply -f deploy/k3s/secrets.yaml
kubectl apply -f deploy/k3s/postgres.yaml
kubectl apply -f deploy/k3s/keycloak.yaml
kubectl apply -f deploy/k3s/seaweedfs.yaml
kubectl apply -f deploy/k3s/opensearch.yaml
kubectl apply -f deploy/k3s/frontend.yaml
# Optional: after uploading map.osm.pbf into the graphhopper-data PVC
# kubectl apply -f deploy/k3s/graphhopper.yaml
kubectl apply -f deploy/knative/backend-service.yaml
```

## 5. Verify Scale-to-Zero

```bash
kn service list -n hosting-parties
kubectl get pods -n hosting-parties -w
```

After ~60–90 seconds with no HTTP traffic, the backend pod terminates (`0/0` replicas) and automatically wakes up on the next request.

## 6. Configure Caddy HTTPS Reverse Proxy

Use `infra/caddy/Caddyfile.prod` on your public ingress host with `APP_DOMAIN=parties.yourdomain.com`. Caddy automatically provisions and renews TLS certificates.
