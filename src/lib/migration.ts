import { db, collection, setDoc, doc, getDocs, OperationType, handleFirestoreError } from "./firebase";
import { Project, EditableContent } from "../types/portfolio";
import { transformLegacyToFull } from "../admin/import/portfolioZipImport";

export async function migrateToFirestore(legacyData: any) {
  const projectsCollection = collection(db, "projects");
  
  // Check if projects already exist in Firestore to avoid overwriting
  const snapshot = await getDocs(projectsCollection);
  if (!snapshot.empty) {
    console.log("Firestore already has projects. Skipping migration.");
    return;
  }

  console.log("Migrating portfolio data to Firestore...");

  // Transform legacy data if needed
  let fullData: EditableContent;
  if (legacyData.theme && legacyData.site && legacyData.sections && legacyData.collections) {
    fullData = legacyData;
  } else if (legacyData.projects && legacyData.config) {
    fullData = transformLegacyToFull(legacyData);
  } else {
    console.error("Invalid migration data format.");
    return;
  }

  try {
    // 1. Migrate Settings
    const settingsRef = doc(db, "settings", "portfolio");
    await setDoc(settingsRef, {
      theme: fullData.theme,
      site: fullData.site,
      sections: fullData.sections,
      updatedAt: new Date().toISOString()
    });
    console.log("Migrated site settings.");

    // 2. Migrate Projects
    for (const project of fullData.collections.projects) {
      const firebaseProject: Project = {
        ...project,
        status: project.status || (project.visible ? 'published' : 'draft'),
        createdAt: project.createdAt || new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      await setDoc(doc(db, "projects", project.id), firebaseProject);
      console.log(`Migrated project: ${project.title}`);
    }

    // 3. Migrate AR Items
    for (const item of fullData.collections.arItems) {
      await setDoc(doc(db, "arItems", item.id), item);
      console.log(`Migrated AR item: ${item.title}`);
    }

    console.log("Migration complete.");
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, "migration");
  }
}
