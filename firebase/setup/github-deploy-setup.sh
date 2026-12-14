#!/usr/bin/env bash
# Configura a publicação automática do BLYSE pelo GitHub Actions, sem chave guardada
# (Workload Identity Federation). Rodar UMA vez no Cloud Shell do projeto.
set -euo pipefail
P=blyse-1eb55
REPO=renatotnegrao-hankx/blyse
SA=github-deploy@$P.iam.gserviceaccount.com
gcloud config set project $P
N=$(gcloud projects describe $P --format='value(projectNumber)')

echo "== Ativando APIs"
gcloud services enable iamcredentials.googleapis.com sts.googleapis.com cloudfunctions.googleapis.com \
  cloudbuild.googleapis.com artifactregistry.googleapis.com run.googleapis.com eventarc.googleapis.com \
  pubsub.googleapis.com firestore.googleapis.com firebaserules.googleapis.com cloudresourcemanager.googleapis.com \
  storage.googleapis.com firebasestorage.googleapis.com firebaseapphosting.googleapis.com \
  developerconnect.googleapis.com secretmanager.googleapis.com cloudbilling.googleapis.com

echo "== Conta de serviço de publicação"
gcloud iam service-accounts describe $SA >/dev/null 2>&1 || \
  gcloud iam service-accounts create github-deploy --display-name="GitHub Actions - publicação do Blyse"
for R in roles/firebase.admin roles/cloudfunctions.admin roles/run.admin roles/artifactregistry.admin \
         roles/cloudbuild.builds.editor roles/iam.serviceAccountUser roles/serviceusage.serviceUsageConsumer \
         roles/eventarc.admin roles/datastore.indexAdmin roles/firebaserules.admin roles/storage.admin \
         roles/secretmanager.viewer roles/pubsub.editor; do
  gcloud projects add-iam-policy-binding $P --member="serviceAccount:$SA" --role="$R" --condition=None -q >/dev/null
done

echo "== Confiança só no repositório $REPO"
gcloud iam workload-identity-pools describe github --location=global >/dev/null 2>&1 || \
  gcloud iam workload-identity-pools create github --location=global --display-name="GitHub"
gcloud iam workload-identity-pools providers describe blyse-repo --location=global --workload-identity-pool=github >/dev/null 2>&1 || \
  gcloud iam workload-identity-pools providers create-oidc blyse-repo --location=global --workload-identity-pool=github \
    --display-name="Repositório Blyse" --issuer-uri="https://token.actions.githubusercontent.com" \
    --attribute-mapping="google.subject=assertion.sub,attribute.repository=assertion.repository,attribute.ref=assertion.ref" \
    --attribute-condition="assertion.repository=='$REPO' && assertion.ref=='refs/heads/main'"
gcloud iam service-accounts add-iam-policy-binding $SA --role=roles/iam.workloadIdentityUser \
  --member="principalSet://iam.googleapis.com/projects/$N/locations/global/workloadIdentityPools/github/attribute.repository/$REPO" -q >/dev/null

echo
echo "PRONTO. Copie a linha abaixo e cole no chat do Claude:"
echo "WIF_PROVIDER=projects/$N/locations/global/workloadIdentityPools/github/providers/blyse-repo"
